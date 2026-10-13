import { setupDatabase, closeSetupDatabase } from '../harness/setup-database';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { createHash, randomUUID } from 'crypto';
import * as request from 'supertest';
import { App } from 'supertest/types';
import {
  createApplication,
  seedIdentity,
  withTenantScope,
} from '../harness/application';
import { FixtureSocket } from '../harness/socket';
import { TokenService } from '../../src/auth/services/tokens/token.service';
import { SessionsService } from '../../src/auth/sessions.service';
import { UserSession } from '../../src/auth/entities/user-session.entity';
import { User } from '../../src/users/entities/user.entity';
import { Project } from '../../src/projects/entities/project.entity';
import { ProjectMember } from '../../src/membership/entities/project-member.entity';
import { ProjectRole } from '../../src/membership/enums/project-role.enum';
import { Role } from '../../src/rbac/entities/role.entity';
import { Permission } from '../../src/rbac/entities/permission.entity';
import { registeredProvider } from '../harness/sensitive-visibility.fixture';
import { TypeOrmUserRepository } from '../../src/database/repositories/typeorm/typeorm-user.repository';
import { PasswordService } from '../../src/auth/services/password.service';
import { LoginCoordinator } from '../../src/auth/services/core/login-coordinator.service';
import { CACHE_CLIENT_TOKEN } from '../../src/cache/constants/cache.tokens';
import {
  ACCOUNT_LOCKOUT_POLICY_TOKEN,
  IAccountLockoutPolicy,
  AccessTokenClaims,
} from '../../src/auth';
import {
  Session,
  SessionStatus,
} from '../../src/session/entities/session.entity';
import {
  SESSION_COMMAND_TOKEN,
  ISessionCommand,
  SessionType,
} from '../../src/session';
import {
  INotificationRouter,
  NOTIFICATION_ROUTER_TOKEN,
  NotificationType,
} from '../../src/notifications';

describe('Whole application credential and invalidation matrix', () => {
  let app: NestExpressApplication;
  let url: string;
  let db: DataSource;
  let identity: Awaited<ReturnType<typeof seedIdentity>>;
  let token: string;
  let refresh: string;
  let claims: AccessTokenClaims;
  let session: UserSession;
  let service: TokenService;
  let redis: Redis;
  let project: Project;
  const jwt = new JwtService();
  const sockets = new Set<FixtureSocket>();
  const matrix: Record<string, unknown>[] = [];
  let scenario = 0;
  const http = () =>
    request
      .agent(app.getHttpServer() as App)
      .set('X-Forwarded-For', `198.51.100.${100 + scenario}`);
  beforeEach(() => {
    scenario++;
  });
  beforeAll(async () => {
    app = await createApplication({ webSockets: true });
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
    db = await setupDatabase(app);
    service = app.get(TokenService);
    redis = app.get<Redis>(CACHE_CLIENT_TOKEN);
    identity = await seedIdentity(app, true);
    project = await db.getRepository(Project).save({
      name: `B2 notification ${randomUUID()}`,
      key: `B2${randomUUID()}`,
      organizationId: identity.organization.id,
    });
    const permission = await db.getRepository(Permission).findOneByOrFail({
      resource: 'projects',
      action: 'view',
    });
    const reader = await db.getRepository(Role).save({
      name: `B2 notification reader ${randomUUID()}`,
      organizationId: identity.organization.id,
      permissions: [permission],
    });
    await db.getRepository(ProjectMember).save({
      projectId: project.id,
      userId: identity.user.id,
      roleName: ProjectRole.MEMBER,
      roleId: reader.id,
    });
    const response = await http()
      .post('/auth/login')
      .send({ email: identity.user.email, password: identity.password })
      .expect(201);
    token = (response.body as { data: { access_token: string } }).data
      .access_token;
    const cookies = response.headers['set-cookie'] as unknown as string[];
    refresh = decodeURIComponent(
      cookies
        .find((cookie) => cookie.startsWith('refresh_token='))!
        .split(';')[0]
        .slice('refresh_token='.length),
    );
    claims = jwt.decode<AccessTokenClaims>(token);
    session = await db
      .getRepository(UserSession)
      .findOneByOrFail({ id: claims.sessionId });
  });
  afterEach(async () => {
    sockets.forEach((socket) => socket.close());
    sockets.clear();
    if (redis.status === 'end') await redis.connect();
    await db.getRepository(User).update(identity.user.id, {
      isActive: true,
      passwordVersion: identity.user.passwordVersion,
      passwordHash: identity.user.passwordHash,
      organizationId: identity.organization.id,
    });
    await db.getRepository(UserSession).save(session);
    await app
      .get<IAccountLockoutPolicy>(ACCOUNT_LOCKOUT_POLICY_TOKEN)
      .clear(identity.user.id);
  });
  afterAll(async () => {
    console.log(JSON.stringify({ securityCredentialMatrix: matrix }));
    await closeSetupDatabase(app);
    await app?.close();
  });
  async function socket(namespace: string, credential = token) {
    const client = await FixtureSocket.open(url, namespace, credential);
    sockets.add(client);
    return client;
  }
  const cases = [
    'valid',
    'refresh',
    'pending-2fa',
    'malformed',
    'wrong-signature',
    'expired',
    'wrong-purpose',
    'verification',
    'password-reset',
    'legacy',
    'revoked',
    'foreign-session',
    'expired-session',
    'deleted-session',
    'locked',
    'password-changed',
    'organization-changed',
    'inactive',
  ];
  it.each(cases)(
    'has identical HTTP and WS admission for %s',
    async (state) => {
      let credential = token;
      if (state === 'refresh') credential = refresh;
      if (state === 'pending-2fa')
        credential = await service.issueTwoFactorSession(
          identity.user.id,
          identity.user.email,
          identity.user.passwordVersion,
        );
      if (state === 'malformed') credential = 'malformed';
      if (state === 'wrong-signature')
        credential = jwt.sign({ ...claims }, { secret: 'wrong-b2-key' });
      if (state === 'expired')
        credential = jwt.sign(
          { ...claims, exp: Math.floor(Date.now() / 1000) - 1 },
          { secret: process.env.JWT_SECRET },
        );
      if (['wrong-purpose', 'verification', 'password-reset'].includes(state))
        credential = jwt.sign(
          {
            ...claims,
            purpose: state === 'password-reset' ? 'password_reset' : state,
          },
          { secret: process.env.JWT_SECRET },
        );
      if (state === 'legacy')
        credential = jwt.sign(
          {
            userId: identity.user.id,
            sub: identity.user.id,
            email: identity.user.email,
          },
          { secret: process.env.JWT_SECRET, expiresIn: 900 },
        );
      if (state === 'revoked') {
        credential = jwt.sign(
          { ...claims, jti: randomUUID() },
          { secret: process.env.JWT_SECRET },
        );
        await service.revoke(
          jwt.decode<AccessTokenClaims>(credential).jti,
          claims.exp,
        );
      }
      if (state === 'foreign-session') {
        const foreign = await seedIdentity(app);
        const pair = await service.issuePair(foreign.user);
        credential = jwt.sign(
          {
            ...claims,
            sessionId: jwt.decode<AccessTokenClaims>(pair.access_token)
              .sessionId,
          },
          { secret: process.env.JWT_SECRET },
        );
      }
      if (state === 'expired-session')
        await db
          .getRepository(UserSession)
          .update(session.id, { expiresAt: new Date(0) });
      if (state === 'deleted-session')
        await app
          .get(SessionsService)
          .revokeSession(session.id, identity.user.id);
      if (state === 'locked') {
        const lock = app.get<IAccountLockoutPolicy>(
          ACCOUNT_LOCKOUT_POLICY_TOKEN,
        );
        for (let n = 0; n < lock.getMaxAttempts(); n++)
          await lock.recordFailure(identity.user.id);
      }
      if (state === 'password-changed')
        await db.getRepository(User).update(identity.user.id, {
          passwordVersion: claims.passwordVersion + 1,
        });
      if (state === 'organization-changed') {
        const other = await seedIdentity(app);
        await db
          .getRepository(User)
          .update(identity.user.id, { organizationId: other.organization.id });
      }
      if (state === 'inactive')
        await db
          .getRepository(User)
          .update(identity.user.id, { isActive: false });
      const status = state === 'valid' ? 200 : 401;
      await http()
        .get('/')
        .set('Authorization', `Bearer ${credential}`)
        .expect(status);
      for (const ns of ['/boards', '/notifications']) {
        const client = await socket(ns, credential);
        const result = await client.admission();
        expect(
          result.startsWith(`${state === 'valid' ? '40' : '44'}${ns},`),
        ).toBe(true);
        if (state === 'valid' && ns === '/boards') {
          client.event('leaveBoard', { boardId: randomUUID() });
          await expect(client.received('left')).resolves.toContain('left');
        }
        matrix.push({
          state,
          http: status,
          namespace: ns,
          handshake: state === 'valid' ? 'admitted' : 'rejected',
        });
      }
    },
  );
  it.each([
    'logout',
    'session-revoke',
    'password-change',
    'account-lock',
    'outage',
  ])(
    'rechecks existing WS messages, notification delivery and reconnect after %s',
    async (state) => {
      const pair = await service.issuePair(identity.user);
      const access = pair.access_token;
      const current = jwt.decode<AccessTokenClaims>(access);
      const boards = await socket('/boards', access);
      expect(await boards.admission()).toContain('40/boards,');
      const notifications = await socket('/notifications', access);
      expect(await notifications.admission()).toContain('40/notifications,');
      await notifications.received('authenticated');
      const [prepared] = await withTenantScope(app, identity.user, () =>
        app
          .get<INotificationRouter>(NOTIFICATION_ROUTER_TOKEN)
          .createMany(
            [identity.user.id],
            'authorized-before-revocation',
            { projectId: project.id },
            NotificationType.ERROR,
          ),
      );
      expect(prepared).toBeDefined();
      await expect(notifications.received('notification')).resolves.toContain(
        'authorized-before-revocation',
      );
      if (state === 'logout')
        await http()
          .post('/auth/logout')
          .set('Authorization', `Bearer ${access}`)
          .expect(201);
      if (state === 'session-revoke')
        expect(
          await app
            .get(SessionsService)
            .revokeSession(current.sessionId, identity.user.id),
        ).toBe(true);
      if (state === 'password-change') {
        const password = `B2-Only!tiger-glass-4829-${randomUUID()}`;
        const digest = createHash('sha1')
          .update(password)
          .digest('hex')
          .toUpperCase();
        // Only the external HTTP response is synthetic. The real breach parser,
        // password policy, Argon2, CSRF and invalidation pipeline remain active.
        const breachResponse = jest
          .spyOn(globalThis, 'fetch')
          .mockResolvedValue(new Response(`${'0'.repeat(35)}:1\r\n`));
        const csrf = await http()
          .get('/auth/csrf-token')
          .set('Authorization', `Bearer ${access}`)
          .expect(200);
        const csrfToken = (csrf.body as { data: { csrfToken: string } }).data
          .csrfToken;
        try {
          await http()
            .patch(`/users/${identity.user.id}/password`)
            .set('Authorization', `Bearer ${access}`)
            .set('X-CSRF-Token', csrfToken)
            .send({
              currentPassword: identity.password,
              newPassword: password,
              confirmNewPassword: password,
            })
            .expect(200);
          expect(breachResponse).toHaveBeenCalledTimes(1);
          expect(breachResponse).toHaveBeenCalledWith(
            `https://api.pwnedpasswords.com/range/${digest.slice(0, 5)}`,
            expect.objectContaining({ method: 'GET' }),
          );
        } finally {
          breachResponse.mockRestore();
        }
        const user = await db
          .getRepository(User)
          .findOneByOrFail({ id: identity.user.id });
        expect(user.passwordVersion).toBe(current.passwordVersion + 1);
        expect(user.passwordHash).not.toBe(identity.user.passwordHash);
      }
      if (state === 'account-lock') {
        const lock = app.get<IAccountLockoutPolicy>(
          ACCOUNT_LOCKOUT_POLICY_TOKEN,
        );
        for (let n = 0; n < lock.getMaxAttempts(); n++)
          await lock.recordFailure(identity.user.id);
      }
      if (state === 'outage') redis.disconnect();
      await http()
        .get('/')
        .set('Authorization', `Bearer ${access}`)
        .expect(state === 'outage' ? 503 : 401);
      boards.event('leaveBoard', { boardId: randomUUID() });
      await expect(boards.rejected()).resolves.toBeDefined();
      await withTenantScope(app, identity.user, () =>
        registeredProvider<{
          sendToUser(userId: string, payload: unknown): Promise<void>;
        }>(app, 'NotificationsGateway').sendToUser(identity.user.id, {
          ...prepared,
          message: 'must-not-deliver',
        }),
      );
      await expect(notifications.rejected()).resolves.toBeDefined();
      const reconnect = await socket('/boards', access);
      expect(await reconnect.admission()).toContain('44/boards,');
      await expect(
        service.refreshTokens(identity.user.id, pair.refresh_token),
      ).rejects.toThrow();
      if (state === 'outage') {
        await redis.connect();
        await http()
          .get('/')
          .set('Authorization', `Bearer ${access}`)
          .expect(200);
      }
      matrix.push({
        state,
        http: 'rejected',
        messages: 'disconnected',
        notification: 'disconnected',
        reconnect: 'rejected',
        refresh: 'rejected',
      });
    },
  );
  it('preserves notification authenticate event without admitting anonymous private delivery', async () => {
    const client = await FixtureSocket.open(url, '/notifications');
    sockets.add(client);
    expect(await client.admission()).toContain('40/notifications,');
    client.event('authenticate', { token });
    await expect(client.received('authenticated')).resolves.toContain(
      identity.user.id,
    );
    await withTenantScope(app, identity.user, () =>
      app
        .get<INotificationRouter>(NOTIFICATION_ROUTER_TOKEN)
        .createMany(
          [identity.user.id],
          'accepted',
          { projectId: project.id },
          NotificationType.ERROR,
        ),
    );
    await expect(client.received('notification')).resolves.toContain(
      'accepted',
    );
  });
  it('binds supplemental Session-domain IDs and never revives expired/locked/foreign state', async () => {
    const command = app.get<ISessionCommand>(SESSION_COMMAND_TOKEN);
    const own = await withTenantScope(app, identity.user, () =>
      command.createSession({
        userId: identity.user.id,
        organizationId: identity.organization.id,
        type: SessionType.WEB,
      }),
    );
    const admitted = await http()
      .get('/')
      .set('Authorization', `Bearer ${token}`)
      .set('x-session-id', own.sessionId)
      .expect(200);
    expect(admitted.body).toMatchObject({
      success: true,
      data: 'Hello World!',
    });
    const other = await seedIdentity(app);
    const foreign = await withTenantScope(app, other.user, () =>
      command.createSession({
        userId: other.user.id,
        type: SessionType.WEB,
      }),
    );
    await http()
      .get('/')
      .set('Authorization', `Bearer ${token}`)
      .set('x-session-id', foreign.sessionId)
      .expect(401);
    for (const patch of [
      { expiresAt: new Date(0) },
      { status: SessionStatus.TERMINATED },
      { status: SessionStatus.SUSPENDED, isLocked: true },
    ]) {
      await db
        .getRepository(Session)
        .update({ sessionId: own.sessionId }, patch);
      await http()
        .get('/')
        .set('Authorization', `Bearer ${token}`)
        .set('x-session-id', own.sessionId)
        .expect(401);
    }
  });
  it('preserves refresh cookie/CSRF response and access purpose through actual registered guards', async () => {
    const pair = await service.issuePair(identity.user);
    const csrf = randomUUID();
    const response = await http()
      .get('/auth/refresh')
      .set(
        'Origin',
        app.get(ConfigService).get<{ frontendUrl: string }>('app')!.frontendUrl,
      )
      .set('Cookie', [
        `refresh_token=${pair.refresh_token}`,
        `csrf_token=${csrf}`,
      ])
      .set('X-CSRF-Token', csrf)
      .expect(200);
    const data = (
      response.body as { data: { access_token: string; expires_in: number } }
    ).data;
    expect(data.expires_in).toBe(900);
    expect(await service.verifyAccess(data.access_token)).toMatchObject({
      purpose: 'access',
      userId: identity.user.id,
    });
    expect(response.headers['set-cookie']).toBeDefined();
    await http()
      .get('/auth/refresh')
      .set(
        'Origin',
        app.get(ConfigService).get<{ frontendUrl: string }>('app')!.frontendUrl,
      )
      .set('Cookie', [
        `refresh_token=${pair.refresh_token}`,
        `csrf_token=${csrf}`,
      ])
      .set('X-CSRF-Token', csrf)
      .expect(403);
  });

  it('does not claim successful logout after a real Redis write denial; recovery admits the unrevoked credential', async () => {
    const pair = await service.issuePair(identity.user);
    const aclUser = `b2logout${randomUUID().replaceAll('-', '')}`;
    const { fixtureUrl } = await import('../harness/dependencies');
    const admin = new Redis(fixtureUrl('TEST_REDIS_URL').toString());
    await new Promise<void>((resolve) => admin.once('ready', resolve));
    await admin.acl(
      'SETUSER',
      aclUser,
      'on',
      '>synthetic-b2-only',
      '~*',
      '+get',
      '+ping',
      '+select',
      '+info',
      '+client',
    );
    try {
      await redis.auth(aclUser, 'synthetic-b2-only');
      const response = await http()
        .post('/auth/logout')
        .set('Authorization', `Bearer ${pair.access_token}`)
        .expect(503);
      expect(response.body).toHaveProperty('statusCode', 503);
      expect(response.headers['set-cookie']).toBeUndefined();
    } finally {
      await redis.auth(
        'default',
        decodeURIComponent(fixtureUrl('TEST_REDIS_URL').password),
      );
      await admin.acl('DELUSER', aclUser);
      await admin.quit();
    }
    await http()
      .get('/')
      .set('Authorization', `Bearer ${pair.access_token}`)
      .expect(200);
    matrix.push({
      state: 'logout-write-denied',
      response: 503,
      afterRecovery: 'unrevoked valid credential admitted',
    });
  });

  it('rotates exact refresh credentials with at most one competing winner and detects reuse', async () => {
    const pair = await service.issuePair(identity.user);
    const results = await Promise.allSettled([
      service.refreshTokens(identity.user.id, pair.refresh_token),
      service.refreshTokens(identity.user.id, pair.refresh_token),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled').length,
    ).toBeLessThanOrEqual(1);
    expect(results.some((result) => result.status === 'rejected')).toBe(true);
    await expect(
      service.refreshTokens(identity.user.id, pair.refresh_token),
    ).rejects.toThrow();
  });

  async function passwordChangeWins(writer: 'logout' | 'profile') {
    const owner = await service.issuePair(identity.user);
    const sibling = await service.issuePair(identity.user);
    const save = Object.getOwnPropertyDescriptor(
      TypeOrmUserRepository.prototype,
      'save',
    )!.value as TypeOrmUserRepository['save'];
    let releaseWrite!: () => void;
    let writeStarted!: () => void;
    const released = new Promise<void>((resolve) => {
      releaseWrite = resolve;
    });
    const started = new Promise<void>((resolve) => {
      writeStarted = resolve;
    });
    // Pause stale whole-user writes, then execute the real TypeORM save after
    // password rotation. Auth-row/Redis writes stay real.
    const saveBoundary = jest
      .spyOn(TypeOrmUserRepository.prototype, 'save')
      .mockImplementation(async function (user) {
        if (
          user.id === identity.user.id &&
          (writer === 'logout'
            ? user.hashedRefreshToken === null
            : user.name === 'B2 updated profile') &&
          user.passwordVersion === identity.user.passwordVersion
        ) {
          writeStarted();
          await released;
        }
        return Reflect.apply(save, this, [user]);
      });
    const operation =
      writer === 'logout'
        ? http().post('/auth/logout')
        : http()
            .patch(`/users/${identity.user.id}`)
            .send({ name: 'B2 updated profile' });
    const write = operation
      .set('Authorization', `Bearer ${sibling.access_token}`)
      .then((response) => response);
    const password = `B2-Race!tiger-glass-4829-${randomUUID()}`;
    const digest = createHash('sha1')
      .update(password)
      .digest('hex')
      .toUpperCase();
    const breachResponse = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(`${'0'.repeat(35)}:1\r\n`));
    try {
      // Corrected operations finish without this snapshot save. The old path
      // reaches the pause, allowing the concurrent password change to finish.
      await Promise.race([started, write]);
      const csrf = await http()
        .get('/auth/csrf-token')
        .set('Authorization', `Bearer ${owner.access_token}`)
        .expect(200);
      const csrfToken = (csrf.body as { data: { csrfToken: string } }).data
        .csrfToken;
      await http()
        .patch(`/users/${identity.user.id}/password`)
        .set('Authorization', `Bearer ${owner.access_token}`)
        .set('X-CSRF-Token', csrfToken)
        .send({
          currentPassword: identity.password,
          newPassword: password,
          confirmNewPassword: password,
        })
        .expect(200);
      expect(breachResponse).toHaveBeenCalledTimes(1);
      expect(breachResponse).toHaveBeenCalledWith(
        `https://api.pwnedpasswords.com/range/${digest.slice(0, 5)}`,
        expect.objectContaining({ method: 'GET' }),
      );
      await http()
        .get('/')
        .set('Authorization', `Bearer ${owner.access_token}`)
        .expect(401);
      releaseWrite();
      expect((await write).status).toBe(writer === 'logout' ? 201 : 200);
      const user = await db
        .getRepository(User)
        .findOneByOrFail({ id: identity.user.id });
      expect(user.passwordVersion).toBe(identity.user.passwordVersion + 1);
      expect(user.passwordHash).not.toBe(identity.user.passwordHash);
      if (writer === 'profile') expect(user.name).toBe('B2 updated profile');
      await http()
        .get('/')
        .set('Authorization', `Bearer ${owner.access_token}`)
        .expect(401);
    } finally {
      releaseWrite();
      await write;
      saveBoundary.mockRestore();
      breachResponse.mockRestore();
    }
  }
  it('never lets a sibling logout roll back a completed password change', () =>
    passwordChangeWins('logout'));
  it('never lets a profile update roll back a completed password change', () =>
    passwordChangeWins('profile'));

  it('allows only one concurrent password rotation from the same generation', async () => {
    const pair = await service.issuePair(identity.user);
    const csrf = await http()
      .get('/auth/csrf-token')
      .set('Authorization', `Bearer ${pair.access_token}`)
      .expect(200);
    const csrfToken = (csrf.body as { data: { csrfToken: string } }).data
      .csrfToken;
    let releaseFirst!: () => void;
    let firstStarted!: () => void;
    const released = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const started = new Promise<void>((resolve) => {
      firstStarted = resolve;
    });
    let calls = 0;
    // Both real requests have read the same generation before either persists.
    // Only the external HIBP response is controlled to order the race.
    const breachResponse = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => {
        if (++calls === 1) {
          firstStarted();
          await released;
        }
        return new Response(`${'0'.repeat(35)}:1\r\n`);
      });
    const firstPassword = `B2-First!tiger-glass-4829-${randomUUID()}`;
    const secondPassword = `B2-Second!tiger-glass-4829-${randomUUID()}`;
    const rotate = (password: string) =>
      http()
        .patch(`/users/${identity.user.id}/password`)
        .set('Authorization', `Bearer ${pair.access_token}`)
        .set('X-CSRF-Token', csrfToken)
        .send({
          currentPassword: identity.password,
          newPassword: password,
          confirmNewPassword: password,
        })
        .then((response) => response);
    const first = rotate(firstPassword);
    try {
      await Promise.race([started, first]);
      const second = await rotate(secondPassword);
      expect(second.status).toBe(200);
      const principal = await app
        .get(LoginCoordinator)
        .validateUser(identity.user.email, secondPassword);
      if (!principal) throw new Error('Winning password must authenticate');
      releaseFirst();
      expect((await first).status).toBe(409);
      const currentPair = await service.issuePair(principal);
      expect(
        await service.verifyAccess(currentPair.access_token),
      ).toMatchObject({
        passwordVersion: identity.user.passwordVersion + 1,
      });
      const user = await db
        .getRepository(User)
        .findOneByOrFail({ id: identity.user.id });
      expect(user.passwordVersion).toBe(identity.user.passwordVersion + 1);
      expect(
        await app
          .get(PasswordService)
          .verify(secondPassword, user.passwordHash),
      ).toBe(true);
      expect(
        await app.get(PasswordService).verify(firstPassword, user.passwordHash),
      ).toBe(false);
      expect(breachResponse).toHaveBeenCalledTimes(2);
      for (const password of [firstPassword, secondPassword]) {
        const digest = createHash('sha1')
          .update(password)
          .digest('hex')
          .toUpperCase();
        expect(breachResponse).toHaveBeenCalledWith(
          `https://api.pwnedpasswords.com/range/${digest.slice(0, 5)}`,
          expect.objectContaining({ method: 'GET' }),
        );
      }
    } finally {
      releaseFirst();
      await first;
      breachResponse.mockRestore();
    }
  });
});
