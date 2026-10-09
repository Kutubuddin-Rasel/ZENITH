import { setupDatabase, closeSetupDatabase } from '../harness/setup-database';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
import * as request from 'supertest';
import { App } from 'supertest/types';
import {
  createApplication,
  seedIdentity,
  withTenantScope,
  denyFixtureSelect,
} from '../harness/application';
import { TokenService } from '../../src/auth/services/tokens/token.service';
import { API_KEY_COMMAND_TOKEN, IApiKeyCommand } from '../../src/api-keys';
import { Issue } from '../../src/issues/entities/issue.entity';
import { Project } from '../../src/projects/entities/project.entity';
import Redis from 'ioredis';
import { ThrottlerStorage } from '@nestjs/throttler';
import { SecurityThrottlerStorage } from '../../src/common/adapters/security-throttler-storage';
import { CACHE_CLIENT_TOKEN } from '../../src/cache/constants/cache.tokens';
import {
  ACCOUNT_LOCKOUT_POLICY_TOKEN,
  IAccountLockoutPolicy,
} from '../../src/auth';
import { User } from '../../src/users/entities/user.entity';
import { IAccessChecker, IAccessRuleCommand } from '../../src/access-control';
import {
  IPAccessRule,
  AccessRuleStatus,
  AccessRuleType,
  IPType,
} from '../../src/access-control/entities/ip-access-rule.entity';
import { fixtureUrl } from '../harness/dependencies';
import { ApiKey } from '../../src/api-keys/entities/api-key.entity';

describe('Whole application browser and API-key admission', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  let identity: Awaited<ReturnType<typeof seedIdentity>>;
  let project: Project;
  let issue: Issue;
  let token: string;
  let origin: string;
  let commands: IApiKeyCommand;
  const matrix: Record<string, unknown>[] = [];
  beforeAll(async () => {
    app = await createApplication();
    await app.listen(0, '127.0.0.1');
    db = await setupDatabase(app);
    identity = await seedIdentity(app);
    project = await db.getRepository(Project).save({
      name: randomUUID(),
      key: randomUUID(),
      organizationId: identity.organization.id,
    });
    issue = await db.getRepository(Issue).save({
      title: 'Synthetic B3',
      projectId: project.id,
      reporterId: identity.user.id,
    });
    token = (await app.get(TokenService).issuePair(identity.user)).access_token;
    origin = app
      .get(ConfigService)
      .get<{ frontendUrl: string }>('app')!.frontendUrl;
    commands = app.get<IApiKeyCommand>(API_KEY_COMMAND_TOKEN);
  });
  afterAll(async () => {
    console.log(JSON.stringify({ admissionMatrix: matrix }));
    await closeSetupDatabase(app);
    await app?.close();
  });
  const http = () => request(app.getHttpServer() as App);
  const beat = () => ({
    ticketId: issue.id,
    projectId: project.id,
    userId: identity.user.id,
  });
  async function key(scopes = ['issues:write']) {
    return withTenantScope(app, identity.user, () =>
      commands.create(
        { userId: identity.user.id, organizationId: identity.organization.id },
        { name: 'Synthetic B3', scopes, projectId: project.id },
      ),
    );
  }
  it('admits the deliberate key-only route without JWT or browser CSRF', async () => {
    const issued = await key();
    const response = await http()
      .post('/telemetry/beat')
      .set('x-api-key', issued.plainKey)
      .send(beat());
    matrix.push({
      scenario: 'key-only',
      expected: 202,
      actual: response.status,
    });
    expect(response.status).toBe(202);
  });
  it('rejects hostile origin even with a valid refresh cookie and matching CSRF pair', async () => {
    const pair = await app.get(TokenService).issuePair(identity.user);
    const csrf = randomUUID();
    const response = await http()
      .get('/auth/refresh')
      .set('Cookie', [
        `refresh_token=${pair.refresh_token}`,
        `csrf_token=${csrf}`,
      ])
      .set('X-CSRF-Token', csrf)
      .set('Origin', 'https://attacker.example.invalid');
    matrix.push({
      scenario: 'hostile-origin',
      expected: 403,
      actual: response.status,
    });
    expect(response.status).toBe(403);
  });
  it('preserves allowed-origin refresh and bearer-only access', async () => {
    const pair = await app.get(TokenService).issuePair(identity.user);
    const csrf = randomUUID();
    await http()
      .get('/auth/refresh')
      .set('Cookie', [
        `refresh_token=${pair.refresh_token}`,
        `csrf_token=${csrf}`,
      ])
      .set('X-CSRF-Token', csrf)
      .set('Origin', origin)
      .expect(200);
    const bearer = await http()
      .get('/')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(bearer.status).toBe(200);
  });
  it('keeps JWT-only routes closed to an API key alone', async () => {
    const issued = await key();
    const denied = await http()
      .get('/api-keys')
      .set('x-api-key', issued.plainKey)
      .expect(401);
    expect(denied.status).toBe(401);
  });
  it('returns the raw key only on issuance and persists a verifiable hash', async () => {
    const response = await http()
      .post('/api-keys')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Synthetic B3 HTTP',
        scopes: ['issues:write'],
        projectId: project.id,
      })
      .expect(201);
    const issued = response.body as {
      data: { key: string; apiKey: { id: string } };
    };
    const row = await db
      .getRepository(ApiKey)
      .findOneByOrFail({ id: issued.data.apiKey.id });
    expect(row.keyHash).toMatch(/^\$2[aby]\$/);
    expect(JSON.stringify(row)).not.toContain(issued.data.key);
    const detail = await http()
      .get(`/api-keys/${row.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(JSON.stringify(detail.body)).not.toContain(issued.data.key);
    expect(JSON.stringify(detail.body)).not.toContain('keyHash');
  });

  it.each([
    'malformed',
    'unknown',
    'disabled',
    'revoked',
    'expired',
    'grace-expired',
    'scope',
    'ip',
    'inactive-owner',
    'locked-owner',
    'foreign-project-owner',
  ])('rejects distinct key failure: %s', async (scenario) => {
    const issued = await key(
      scenario === 'scope' ? ['issues:read'] : ['issues:write'],
    );
    let credential = issued.plainKey;
    const repo = db.getRepository(ApiKey);
    if (scenario === 'malformed') credential = 'zth_live_bad';
    if (scenario === 'unknown') await repo.delete(issued.apiKey.id);
    if (scenario === 'revoked')
      await withTenantScope(app, identity.user, () =>
        commands.revoke({ userId: identity.user.id }, issued.apiKey.id),
      );
    if (scenario === 'disabled')
      await repo.update(issued.apiKey.id, { isActive: false });
    if (scenario === 'expired')
      await repo.update(issued.apiKey.id, { expiresAt: new Date(0) });
    if (scenario === 'grace-expired')
      await repo.update(issued.apiKey.id, { revokeAt: new Date(0) });
    if (scenario === 'ip')
      await repo.update(issued.apiKey.id, { allowedIps: ['203.0.113.222'] });
    if (scenario === 'inactive-owner')
      await db
        .getRepository(User)
        .update(identity.user.id, { isActive: false });
    if (scenario === 'locked-owner')
      for (let n = 0; n < 5; n++)
        await app
          .get<IAccountLockoutPolicy>(ACCOUNT_LOCKOUT_POLICY_TOKEN)
          .recordFailure(identity.user.id);
    if (scenario === 'foreign-project-owner') {
      const foreign = await seedIdentity(app);
      const other = await db.getRepository(Project).save({
        name: randomUUID(),
        key: randomUUID(),
        organizationId: foreign.organization.id,
      });
      await repo.update(issued.apiKey.id, { projectId: other.id });
    }
    try {
      const response = await http()
        .post('/telemetry/beat')
        .set('x-api-key', credential)
        .send(beat());
      const expected = scenario === 'ip' ? 403 : 401;
      matrix.push({
        scenario,
        auth: 'API key',
        sharedState: 'PG/Redis ready',
        expected,
        actual: response.status,
        message: (response.body as { message: string }).message,
      });
      expect(response.status).toBe(expected);
    } finally {
      await db.getRepository(User).update(identity.user.id, { isActive: true });
      await app
        .get<IAccountLockoutPolicy>(ACCOUNT_LOCKOUT_POLICY_TOKEN)
        .clear(identity.user.id);
    }
  });
  it('binds heartbeat user and project to persisted key identity', async () => {
    const issued = await key();
    const wrongUser = await http()
      .post('/telemetry/beat')
      .set('x-api-key', issued.plainKey)
      .send({ ...beat(), userId: randomUUID() });
    expect(wrongUser.status).toBe(403);
    const other = await db.getRepository(Project).save({
      name: randomUUID(),
      key: randomUUID(),
      organizationId: identity.organization.id,
    });
    const otherIssue = await db
      .getRepository(Issue)
      .save({ title: 'Synthetic other project', projectId: other.id });
    const wrongProject = await http()
      .post('/telemetry/beat')
      .set('x-api-key', issued.plainKey)
      .send({ ...beat(), projectId: other.id, ticketId: otherIssue.id });
    expect(wrongProject.status).toBe(403);
    matrix.push({
      scenario: 'wrong-user/project',
      expected: [403, 403],
      actual: [wrongUser.status, wrongProject.status],
    });
  });
  it('unbound keys still cannot target another organization or a foreign issue', async () => {
    const issued = await withTenantScope(app, identity.user, () =>
      commands.create(
        { userId: identity.user.id },
        { name: 'Synthetic unbound', scopes: ['issues:write'] },
      ),
    );
    const foreign = await seedIdentity(app);
    const other = await db.getRepository(Project).save({
      name: randomUUID(),
      key: randomUUID(),
      organizationId: foreign.organization.id,
    });
    const otherIssue = await db
      .getRepository(Issue)
      .save({ title: 'Synthetic foreign issue', projectId: other.id });
    const wrongOrg = await http()
      .post('/telemetry/beat')
      .set('x-api-key', issued.plainKey)
      .send({ ...beat(), projectId: other.id, ticketId: otherIssue.id });
    const wrongIssue = await http()
      .post('/telemetry/beat')
      .set('x-api-key', issued.plainKey)
      .send({ ...beat(), ticketId: otherIssue.id });
    expect(wrongOrg.status).toBe(401);
    expect(wrongIssue.status).toBe(401);
    const allowed = await http()
      .post('/telemetry/beat')
      .set('x-api-key', issued.plainKey)
      .send(beat());
    expect(allowed.status).toBe(202);
    matrix.push({
      scenario: 'unbound-org/issue',
      expected: [401, 401, 202],
      actual: [wrongOrg.status, wrongIssue.status, allowed.status],
    });
  });
  it('supports the existing key Bearer form without accepting a user JWT at a key route', async () => {
    const issued = await key();
    const keyResponse = await http()
      .post('/telemetry/beat')
      .set('Authorization', `Bearer ${issued.plainKey}`)
      .send(beat());
    const jwtResponse = await http()
      .post('/telemetry/beat')
      .set('Authorization', `Bearer ${token}`)
      .send(beat());
    expect(keyResponse.status).toBe(202);
    expect(jwtResponse.status).toBe(401);
  });
  it.each([
    'missing-header',
    'missing-cookie-token',
    'wrong-header',
    'mismatched-cookie',
    'missing-origin',
    'null-origin',
    'origin-path',
    'spoofed-host',
    'mixed-bearer',
  ])('rejects cookie refresh failure: %s', async (scenario) => {
    const pair = await app.get(TokenService).issuePair(identity.user);
    const csrf = randomUUID();
    const cookies = [`refresh_token=${pair.refresh_token}`];
    if (scenario !== 'missing-cookie-token')
      cookies.push(
        `csrf_token=${scenario === 'mismatched-cookie' ? randomUUID() : csrf}`,
      );
    const call = http()
      .get('/auth/refresh')
      .set('Cookie', cookies)
      .set(
        'X-Forwarded-For',
        `198.51.100.${100 + ['missing-header', 'missing-cookie-token', 'wrong-header', 'mismatched-cookie', 'missing-origin', 'null-origin', 'origin-path', 'spoofed-host', 'mixed-bearer'].indexOf(scenario)}`,
      );
    if (scenario !== 'missing-header')
      call.set(
        'X-CSRF-Token',
        scenario === 'wrong-header' ? randomUUID() : csrf,
      );
    if (scenario !== 'missing-origin')
      call.set(
        'Origin',
        scenario === 'null-origin'
          ? 'null'
          : scenario === 'origin-path'
            ? origin + '/path'
            : scenario === 'spoofed-host' || scenario === 'mixed-bearer'
              ? 'https://attacker.example.invalid'
              : origin,
      );
    if (scenario === 'spoofed-host')
      call.set('X-Forwarded-Host', new URL(origin).host);
    if (scenario === 'mixed-bearer')
      call.set('Authorization', `Bearer ${token}`);
    const response = await call;
    matrix.push({
      scenario,
      auth: 'refresh cookie',
      expected: 403,
      actual: response.status,
    });
    expect(response.status).toBe(403);
  });
  it('allows approved Referer fallback but cookies alone never authenticate user bearer routes', async () => {
    const pair = await app.get(TokenService).issuePair(identity.user);
    const csrf = randomUUID();
    const allowed = await http()
      .get('/auth/refresh')
      .set('Cookie', [
        `refresh_token=${pair.refresh_token}`,
        `csrf_token=${csrf}`,
      ])
      .set('X-CSRF-Token', csrf)
      .set('Referer', origin + '/account');
    expect(allowed.status).toBe(200);
    const denied = await http()
      .get('/')
      .set('Cookie', [
        `refresh_token=${pair.refresh_token}`,
        `access_token=${token}`,
      ]);
    expect(denied.status).toBe(401);
  });
  it('ordinary and foreign users cannot activate admin or emergency access', async () => {
    const anonymous = await http()
      .post('/access-control/emergency-access')
      .send({
        ipAddress: '203.0.113.3',
        reason: 'Synthetic',
        expiresAt: new Date(Date.now() + 60000),
      });
    const ordinary = await http()
      .post('/access-control/emergency-access')
      .set('Authorization', `Bearer ${token}`)
      .send({
        ipAddress: '203.0.113.3',
        reason: 'Synthetic',
        expiresAt: new Date(Date.now() + 60000),
      });
    const foreign = await seedIdentity(app);
    const foreignToken = (await app.get(TokenService).issuePair(foreign.user))
      .access_token;
    const foreignResponse = await http()
      .post('/access-control/rules')
      .set('Authorization', `Bearer ${foreignToken}`)
      .send({
        name: 'Synthetic',
        ipAddress: '203.0.113.3',
        ruleType: 'whitelist',
      });
    matrix.push({
      scenario: 'emergency/admin authority',
      expected: [401, 403, 403],
      actual: [anonymous.status, ordinary.status, foreignResponse.status],
    });
    expect(anonymous.status).toBe(401);
    expect(ordinary.status).toBe(403);
    expect(foreignResponse.status).toBe(403);
  });
  it('valid emergency state expires, cannot cross tenant, and removal is authoritative immediately', async () =>
    withTenantScope(app, identity.user, async () => {
      const repo = db.getRepository(IPAccessRule);
      const rule = await repo.save({
        name: 'Synthetic emergency',
        ruleType: AccessRuleType.WHITELIST,
        ipType: IPType.SINGLE,
        ipAddress: '203.0.113.91',
        organizationId: identity.organization.id,
        createdBy: identity.user.id,
        isEmergency: true,
        emergencyReason: 'Synthetic bounded test',
        expiresAt: new Date(Date.now() + 60000),
        isActive: true,
        status: AccessRuleStatus.ACTIVE,
        requiresApproval: false,
      });
      await withTenantScope(app, identity.user, () =>
        expect(
          app
            .get(IAccessRuleCommand)
            .update(
              rule.id,
              { isActive: true },
              { organizationId: randomUUID(), isSuperAdmin: false },
            ),
        ).rejects.toThrow('another organization'),
      );
      const checker = app.get(IAccessChecker);
      expect(
        (
          await checker.checkAccess(
            rule.ipAddress,
            identity.user.id,
            '',
            undefined,
            undefined,
            identity.organization.id,
          )
        ).allowed,
      ).toBe(true);
      expect(
        (
          await checker.checkAccess(
            rule.ipAddress,
            identity.user.id,
            '',
            undefined,
            undefined,
            randomUUID(),
          )
        ).allowed,
      ).toBe(false);
      await repo.update(rule.id, { expiresAt: new Date(0) });
      expect(
        (
          await checker.checkAccess(
            rule.ipAddress,
            identity.user.id,
            '',
            undefined,
            undefined,
            identity.organization.id,
          )
        ).allowed,
      ).toBe(false);
      await repo.update(rule.id, {
        expiresAt: new Date(Date.now() + 60000),
        requiresApproval: true,
      });
      expect(
        (
          await checker.checkAccess(
            rule.ipAddress,
            identity.user.id,
            '',
            undefined,
            undefined,
            identity.organization.id,
          )
        ).allowed,
      ).toBe(false);
      await withTenantScope(app, identity.user, () =>
        app
          .get(IAccessRuleCommand)
          .update(
            rule.id,
            { status: AccessRuleStatus.INACTIVE, isActive: false },
            { organizationId: identity.organization.id, isSuperAdmin: false },
          ),
      );
      await repo.delete(rule.id);
      expect(
        (
          await checker.checkAccess(
            rule.ipAddress,
            identity.user.id,
            '',
            undefined,
            undefined,
            identity.organization.id,
          )
        ).allowed,
      ).toBe(false);
    }));
  it('emergency creation requires reason and a finite future expiry at the existing command boundary', async () => {
    const command = app.get(IAccessRuleCommand);
    for (const bad of [
      { emergencyReason: '', expiresAt: new Date(Date.now() + 60000) },
      { emergencyReason: 'Synthetic', expiresAt: new Date(0) },
      { emergencyReason: 'Synthetic', expiresAt: new Date('invalid') },
    ]) {
      await expect(
        command.create(
          {
            name: 'Synthetic bad',
            ipAddress: '203.0.113.12',
            ipType: IPType.SINGLE,
            ruleType: AccessRuleType.WHITELIST,
            isEmergency: true,
            createdBy: identity.user.id,
            ...bad,
          },
          { organizationId: identity.organization.id, isSuperAdmin: false },
        ),
      ).rejects.toThrow('reason and future expiry');
    }
  });
  it('security-sensitive HTTP paths do not run unmetered after global Redis disconnect', async () => {
    const meter = app.get<SecurityThrottlerStorage>(ThrottlerStorage).redis;
    const ended = new Promise<void>((resolve) => meter.once('end', resolve));
    meter.disconnect();
    await ended;
    try {
      const calls = [
        http().post('/auth/login').send({}),
        http().get('/auth/refresh'),
        http()
          .post('/api-keys')
          .set('Authorization', `Bearer ${token}`)
          .send({}),
        http()
          .patch(`/users/${identity.user.id}/password`)
          .set('Authorization', `Bearer ${token}`)
          .send({}),
        http()
          .post('/access-control/emergency-access')
          .set('Authorization', `Bearer ${token}`)
          .send({}),
        http()
          .post('/access-control/rules')
          .set('Authorization', `Bearer ${token}`)
          .send({}),
      ];
      for (const call of calls) {
        const response = await call;
        expect(response.status).toBe(503);
        matrix.push({
          scenario: 'global meter disconnect',
          route: call.url,
          expected: 503,
          actual: response.status,
        });
      }
    } finally {
      await meter.connect();
    }
    const recovered = await http()
      .get('/')
      .set('Authorization', `Bearer ${token}`);
    expect(recovered.status).toBe(200);
  });
  it('key counters and cookie penalty state reject actual Redis command errors and preserve state after recovery', async () => {
    const redis = app.get<Redis>(CACHE_CLIENT_TOKEN);
    const admin = new Redis(fixtureUrl('TEST_REDIS_URL').href);
    await new Promise<void>((resolve) => admin.once('ready', resolve));
    const acl = `b3acl${randomUUID().replaceAll('-', '')}`;
    const issued = await key();
    const pair = await app.get(TokenService).issuePair(identity.user);
    await admin.acl(
      'SETUSER',
      acl,
      'on',
      '>synthetic-b3-only',
      '~*',
      '+get',
      '+ping',
      '+info',
      '+client',
      '+select',
    );
    try {
      await redis.auth(acl, 'synthetic-b3-only');
      const denied = await http()
        .post('/telemetry/beat')
        .set('x-api-key', issued.plainKey)
        .send(beat());
      expect(denied.status).toBe(503);
      const cookieDenied = await http()
        .get('/auth/refresh')
        .set('Cookie', [
          `refresh_token=${pair.refresh_token}`,
          'csrf_token=Synthetic',
        ])
        .set('Origin', origin)
        .set('X-CSRF-Token', 'Wrong')
        .set('X-Forwarded-For', '198.51.100.199');
      expect(cookieDenied.status).toBe(503);
      matrix.push({
        scenario: 'actual EVAL denial',
        expected: [503, 503],
        actual: [denied.status, cookieDenied.status],
      });
    } finally {
      await redis.auth(
        'default',
        decodeURIComponent(fixtureUrl('TEST_REDIS_URL').password),
      );
      await admin.acl('DELUSER', acl);
      await admin.quit();
    }
    const recovered = await http()
      .post('/telemetry/beat')
      .set('x-api-key', issued.plainKey)
      .send(beat());
    expect(recovered.status).toBe(202);
  });
  it('authoritative access-rule read failure returns unavailable and recovery never reuses emergency allow', async () => {
    const checker = app.get(IAccessChecker);
    await denyFixtureSelect('ip_access_rules', async () => {
      await expect(
        checker.checkAccess(
          '203.0.113.12',
          identity.user.id,
          '',
          undefined,
          undefined,
          identity.organization.id,
        ),
      ).rejects.toThrow('Access state unavailable');
    });
    expect(
      (
        await checker.checkAccess(
          '203.0.113.12',
          identity.user.id,
          '',
          undefined,
          undefined,
          identity.organization.id,
        )
      ).allowed,
    ).toBe(false);
    matrix.push({
      scenario: 'authoritative PG rule read unavailable',
      expected: '503 then deny on recovery',
      actual: '503 then deny on recovery',
    });
  });
  it('corrupt persisted key scopes and IP restrictions are unavailable, not a permissive identity', async () => {
    const issued = await key();
    for (const scopes of ['"issues:write"', 'null', '["constructor"]']) {
      await db.query('UPDATE api_keys SET scopes = $1::jsonb WHERE id = $2', [
        scopes,
        issued.apiKey.id,
      ]);
      const response = await http()
        .post('/telemetry/beat')
        .set('x-api-key', issued.plainKey)
        .send(beat());
      expect(response.status).toBe(503);
      matrix.push({
        scenario: 'corrupt scopes',
        persisted: scopes,
        expected: 503,
        actual: response.status,
      });
    }
    await db
      .getRepository(ApiKey)
      .update(issued.apiKey.id, { scopes: ['issues:write'] });
    await db.query(
      'UPDATE api_keys SET "allowedIps" = $1::jsonb WHERE id = $2',
      ['"203.0.113.1"', issued.apiKey.id],
    );
    const response = await http()
      .post('/telemetry/beat')
      .set('x-api-key', issued.plainKey)
      .send(beat());
    expect(response.status).toBe(503);
    matrix.push({
      scenario: 'corrupt allowed IPs',
      expected: 503,
      actual: response.status,
    });
  });
  it('API-key lookup errors are explicit unavailable and recovery rereads persisted identity', async () => {
    const issued = await key();
    await denyFixtureSelect('api_keys', async () => {
      const unavailable = await http()
        .post('/telemetry/beat')
        .set('x-api-key', issued.plainKey)
        .send(beat());
      expect(unavailable.status).toBe(503);
      matrix.push({
        scenario: 'authoritative PG key lookup unavailable',
        expected: 503,
        actual: unavailable.status,
      });
    });
    await db
      .getRepository(ApiKey)
      .update(issued.apiKey.id, { isActive: false });
    const denied = await http()
      .post('/telemetry/beat')
      .set('x-api-key', issued.plainKey)
      .send(beat());
    expect(denied.status).toBe(401);
  });
});
