import { setupDatabase, closeSetupDatabase } from '../harness/setup-database';
import { BoardGateway } from '../../src/gateways/board.gateway';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { createApplication, seedIdentity } from '../harness/application';
import { FixtureSocket } from '../harness/socket';
import { TokenService } from '../../src/auth/services/tokens/token.service';
import { Project } from '../../src/projects/entities/project.entity';
import { Board } from '../../src/boards/entities/board.entity';
import { ProjectMember } from '../../src/membership/entities/project-member.entity';
import { ProjectRole } from '../../src/membership/enums/project-role.enum';
import { User } from '../../src/users/entities/user.entity';
import { Role } from '../../src/rbac/entities/role.entity';
import { Permission } from '../../src/rbac/entities/permission.entity';
import {
  Session,
  SessionStatus,
} from '../../src/session/entities/session.entity';
import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';

describe('C1 whole application authenticated tenant context', () => {
  let app: NestExpressApplication;
  let url: string;
  let own: Project;
  let foreign: Project;
  let ownBoard: Board;
  let foreignBoard: Board;
  let token: string;
  let adminToken: string;
  let foreignUser: User;
  let ownUser: User;
  let ownSession: Session;
  let ownExpiredSession: Session;
  let foreignSession: Session;
  const recordSessions = (record: Record<string, unknown>) => {
    if (process.env.ZENITH_EVIDENCE_DIR)
      appendFileSync(
        `${process.env.ZENITH_EVIDENCE_DIR}/SESSION_HTTP_OUTCOMES.jsonl`,
        `${JSON.stringify({ run: process.env.REDIS_KEY_PREFIX, ...record })}\n`,
      );
  };
  const sockets = new Set<FixtureSocket>();
  beforeAll(async () => {
    app = await createApplication({ webSockets: true });
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
    const db = await setupDatabase(app);
    const role = await app
      .get(DataSource)
      .query<Array<{ role: string }>>('SELECT current_user role');
    expect(role[0].role).toBe('zenith_c2_app');
    const a = await seedIdentity(app);
    const b = await seedIdentity(app);
    ownUser = a.user;
    foreignUser = b.user;
    [ownSession, ownExpiredSession, foreignSession] = await db
      .getRepository(Session)
      .save([
        {
          sessionId: randomUUID(),
          userId: a.user.id,
          lastActivity: new Date(),
          expiresAt: new Date(Date.now() + 600000),
        },
        {
          sessionId: randomUUID(),
          userId: a.user.id,
          lastActivity: new Date(),
          expiresAt: new Date(0),
        },
        {
          sessionId: randomUUID(),
          userId: b.user.id,
          lastActivity: new Date(),
          expiresAt: new Date(0),
          isSuspicious: true,
          ipAddress: '192.0.2.42',
          userAgent: 'C1 foreign session device',
        },
      ]);
    const admin = await seedIdentity(app, true);
    admin.user.organizationId = a.organization.id;
    await db.getRepository(User).save(admin.user);
    own = await db.getRepository(Project).save({
      name: `C1 HTTP A ${a.user.id}`,
      key: `HA${a.user.id}`,
      organizationId: a.organization.id,
    });
    foreign = await db.getRepository(Project).save({
      name: `C1 HTTP B ${b.user.id}`,
      key: `HB${b.user.id}`,
      organizationId: b.organization.id,
    });
    const projectRead = await db.getRepository(Permission).findOneByOrFail({
      resource: 'projects',
      action: 'view',
    });
    const reader = await db.getRepository(Role).save({
      name: `C1 project reader ${randomUUID()}`,
      organizationId: a.organization.id,
      permissions: [projectRead],
    });
    await db.getRepository(ProjectMember).save([
      {
        userId: a.user.id,
        projectId: own.id,
        roleName: ProjectRole.MEMBER,
        roleId: reader.id,
      },
      {
        userId: b.user.id,
        projectId: foreign.id,
        roleName: ProjectRole.MEMBER,
      },
    ]);
    const [leadRole] = await db.query<Array<{ id: string }>>(
      'SELECT id FROM roles WHERE "isSystemRole"=true AND "legacyEnumValue"=$1',
      [ProjectRole.PROJECT_LEAD],
    );
    expect(leadRole).toBeDefined();
    await db.getRepository(ProjectMember).save({
      userId: admin.user.id,
      projectId: own.id,
      roleName: ProjectRole.PROJECT_LEAD,
      roleId: leadRole.id,
    });
    ownBoard = await db
      .getRepository(Board)
      .save({ name: 'C1 A board', projectId: own.id });
    foreignBoard = await db
      .getRepository(Board)
      .save({ name: 'C1 B board', projectId: foreign.id });
    const service = app.get(TokenService);
    token = (await service.issuePair(a.user)).access_token;
    adminToken = (await service.issuePair(admin.user)).access_token;
  }, 70000);
  afterEach(() => {
    sockets.forEach((socket) => socket.close());
    sockets.clear();
  });
  afterAll(async () => {
    await closeSetupDatabase(app);
    await app?.close();
  });

  it('binds authenticated A through the actual global guards and interceptor', async () => {
    const response = await request(app.getHttpServer() as App)
      .get('/projects')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const projects = (response.body as { data: Array<{ id: string }> }).data;
    expect(projects.map((project) => project.id)).toEqual([own.id]);
    expect(JSON.stringify(response.body)).not.toContain(foreign.id);
  });
  it('allows an A administrator to read A without granting foreign tenant access', async () => {
    const response = await request(app.getHttpServer() as App)
      .get(`/projects/${own.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((response.body as { data: { id: string } }).data.id).toBe(own.id);
    const denied = await request(app.getHttpServer() as App)
      .get(`/projects/${foreign.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect([403, 404]).toContain(denied.status);
    expect(JSON.stringify(denied.body)).not.toContain(foreign.name);
  });
  it('denies an ordinary foreign-resource request', async () => {
    const response = await request(app.getHttpServer() as App)
      .get(`/projects/${foreign.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect([403, 404]).toContain(response.status);
    expect(JSON.stringify(response.body)).not.toContain(foreign.name);
  });
  it('denies foreign password administration through the actual CSRF and tenant guards', async () => {
    const db = await setupDatabase(app);
    const before = await db
      .getRepository(User)
      .findOneByOrFail({ id: foreignUser.id });
    const csrf = await request(app.getHttpServer() as App)
      .get('/auth/csrf-token')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const csrfToken = (csrf.body as { data: { csrfToken: string } }).data
      .csrfToken;
    expect(typeof csrfToken).toBe('string');
    await request(app.getHttpServer() as App)
      .patch(`/users/${foreignUser.id}/password`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-CSRF-Token', csrfToken)
      .send({
        currentPassword: 'Synthetic-C1-admin-validation-only!',
        newPassword: 'Synthetic-C1-only-new-password-42!',
        confirmNewPassword: 'Synthetic-C1-only-new-password-42!',
      })
      .expect(404);
    expect(
      await db.getRepository(User).findOneByOrFail({ id: foreignUser.id }),
    ).toEqual(before);
  });
  it('scopes administrator session directory and statistics to the persisted tenant', async () => {
    const ownResponse = await request(app.getHttpServer() as App)
      .get('/sessions/all')
      .query({ userId: ownUser.id })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const foreignResponse = await request(app.getHttpServer() as App)
      .get('/sessions/all')
      .query({ userId: foreignUser.id })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const stats = await request(app.getHttpServer() as App)
      .get('/sessions/stats')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (
        ownResponse.body as { data: { sessions: Array<{ sessionId: string }> } }
      ).data.sessions
        .map((row) => row.sessionId)
        .sort(),
    ).toEqual([ownSession.sessionId, ownExpiredSession.sessionId].sort());
    expect(foreignResponse.body).toMatchObject({
      data: { sessions: [], total: 0 },
    });
    expect(JSON.stringify(foreignResponse.body)).not.toContain(
      foreignSession.sessionId,
    );
    expect(stats.body).toMatchObject({
      data: { totalActive: 2, totalSuspicious: 0, totalLocked: 0 },
    });
    recordSessions({
      case: 'directory and statistics',
      own: ownResponse.body,
      foreign: foreignResponse.body,
      stats: stats.body,
    });
  });
  it('allows an owned session lock and denies a foreign lock with real CSRF', async () => {
    const db = await setupDatabase(app);
    const before = await db
      .getRepository(Session)
      .findOneByOrFail({ id: foreignSession.id });
    const csrf = await request(app.getHttpServer() as App)
      .get('/auth/csrf-token')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const csrfToken = (csrf.body as { data: { csrfToken: string } }).data
      .csrfToken;
    expect(typeof csrfToken).toBe('string');
    const denied = await request(app.getHttpServer() as App)
      .post(`/sessions/${foreignSession.sessionId}/lock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-CSRF-Token', csrfToken)
      .send({ reason: 'C1 foreign session negative' })
      .expect(403);
    const after = await db
      .getRepository(Session)
      .findOneByOrFail({ id: foreignSession.id });
    expect(after).toEqual(before);
    await request(app.getHttpServer() as App)
      .post(`/sessions/${ownSession.sessionId}/lock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-CSRF-Token', csrfToken)
      .send({ reason: 'C1 owned session positive' })
      .expect(200);
    const ownAfter = await db
      .getRepository(Session)
      .findOneByOrFail({ id: ownSession.id });
    expect(ownAfter).toMatchObject({
      isLocked: true,
      status: SessionStatus.SUSPENDED,
    });
    recordSessions({
      case: 'lock',
      foreignStatus: denied.status,
      before,
      after,
      ownAfter,
    });
  });
  it('cleans up only current-tenant expired sessions through the actual admin route', async () => {
    const db = await setupDatabase(app);
    const before = await db
      .getRepository(Session)
      .findOneByOrFail({ id: foreignSession.id });
    const csrf = await request(app.getHttpServer() as App)
      .get('/auth/csrf-token')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const csrfToken = (csrf.body as { data: { csrfToken: string } }).data
      .csrfToken;
    const result = await request(app.getHttpServer() as App)
      .post('/sessions/cleanup')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-CSRF-Token', csrfToken)
      .send({})
      .expect(200);
    expect(result.body).toMatchObject({ data: { cleanedCount: 1 } });
    const after = await db
      .getRepository(Session)
      .findOneByOrFail({ id: foreignSession.id });
    expect(after).toEqual(before);
    const ownAfter = await db
      .getRepository(Session)
      .findOneByOrFail({ id: ownExpiredSession.id });
    expect(ownAfter.status).toBe(SessionStatus.TERMINATED);
    recordSessions({
      case: 'cleanup',
      before,
      after,
      ownAfter,
      response: result.body,
    });
  });
  it('rejects a missing identity before tenant data is released', async () => {
    const response = await request(app.getHttpServer() as App)
      .get('/projects')
      .expect(401);
    expect(JSON.stringify(response.body)).not.toContain(own.id);
  });
  it('retains same-tenant WebSocket board access in a bounded authenticated scope', async () => {
    const socket = await FixtureSocket.open(url, '/boards', token);
    sockets.add(socket);
    expect(await socket.admission()).toMatch(/^40\/boards,/);
    socket.event('joinBoard', { boardId: ownBoard.id });
    expect(await socket.received('joined')).toContain('["joined"');
    const joined = await app
      .get(BoardGateway)
      .server.in(`board:${ownBoard.id}`)
      .fetchSockets();
    expect(joined).toHaveLength(1);
    expect(joined[0].rooms.has(`board:${ownBoard.id}`)).toBe(true);
  });
  it('denies a foreign WebSocket board even with a valid A credential', async () => {
    const socket = await FixtureSocket.open(url, '/boards', token);
    sockets.add(socket);
    expect(await socket.admission()).toMatch(/^40\/boards,/);
    await expect(socket.received('rooms:restored')).resolves.toContain(
      ownBoard.id,
    );
    socket.event('joinBoard', { boardId: foreignBoard.id });
    expect(await socket.received('exception')).toContain('Access denied');
  });
});
