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
  const sockets = new Set<FixtureSocket>();
  beforeAll(async () => {
    app = await createApplication({ webSockets: true });
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
    const db = app.get(DataSource);
    const role = await db.query<Array<{ role: string }>>(
      'SELECT current_user role',
    );
    expect(role[0].role).toBe('zenith_c1_app');
    const a = await seedIdentity(app);
    const b = await seedIdentity(app);
    foreignUser = b.user;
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
    await db.getRepository(ProjectMember).save([
      { userId: a.user.id, projectId: own.id, roleName: ProjectRole.MEMBER },
      {
        userId: b.user.id,
        projectId: foreign.id,
        roleName: ProjectRole.MEMBER,
      },
    ]);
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
    await request(app.getHttpServer() as App)
      .get(`/projects/${foreign.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });
  it('denies an ordinary foreign-resource request', async () => {
    const response = await request(app.getHttpServer() as App)
      .get(`/projects/${foreign.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect([403, 404]).toContain(response.status);
    expect(JSON.stringify(response.body)).not.toContain(foreign.name);
  });
  it('denies foreign password administration through the actual CSRF and tenant guards', async () => {
    const db = app.get(DataSource);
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
    socket.event('joinBoard', { boardId: foreignBoard.id });
    expect(await socket.received('exception')).toContain('Access denied');
  });
});
