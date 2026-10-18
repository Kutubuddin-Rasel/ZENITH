import {
  SAMLConfig,
  SAMLProvider,
} from '../../src/auth/entities/saml-config.entity';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as request from 'supertest';
import type { App } from 'supertest/types';
import { createApplication, withTenantScope } from '../harness/application';
import {
  secretFixture,
  expectNoCanaries,
} from '../harness/secret-protection.fixture';
import { closeSetupDatabase } from '../harness/setup-database';
import { IntegrationService } from '../../src/integrations/services/integration.service';
import { Integration } from '../../src/integrations/entities/integration.entity';
import { User } from '../../src/users/entities/user.entity';
import { Webhook } from '../../src/webhooks/entities/webhook.entity';
import { WebhookLog } from '../../src/webhooks/entities/webhook-log.entity';
import { OrganizationInvitation } from '../../src/organizations/entities/organization-invitation.entity';
import { Invite } from '../../src/invites/entities/invite.entity';
import { ProjectRole } from '../../src/membership/enums/project-role.enum';
import { OrganizationsController } from '../../src/organizations/organizations.controller';
import {
  SyncLog,
  SyncOperation,
  SyncStatus,
} from '../../src/integrations/entities/sync-log.entity';

describe('D2 actual application secret release boundaries', () => {
  let app: NestExpressApplication;
  let fixture: Awaited<ReturnType<typeof secretFixture>>;
  let id: string;
  beforeAll(async () => {
    app = await createApplication();
    fixture = await secretFixture(app);
    id = await fixture.create();
  });
  afterAll(async () => {
    jest.restoreAllMocks();
    await closeSetupDatabase(app);
    await app?.close();
  });

  it.each(['/api/integrations', 'detail'])(
    'returns safe metadata from %s',
    async (path) => {
      const response = await request(app.getHttpServer() as App)
        .get(path === 'detail' ? `/api/integrations/${id}` : path)
        .set('Authorization', `Bearer ${fixture.tokens.lead}`)
        .expect(200);
      expectNoCanaries(response.text, fixture.canaries);
      expect(response.text).not.toMatch(
        /authConfig|encryptedAccessToken|encryptedRefreshToken/,
      );
      expect(response.text).toContain('approved-channel');
      expect(
        response.text.includes(
          (await fixture.stored(id)).authConfig.accessToken!,
        ),
      ).toBe(false);
    },
  );
  it('preserves write-only credentials and URLs through an unrelated update', async () => {
    const before = await fixture.stored(id);
    const response = await request(app.getHttpServer() as App)
      .put(`/api/integrations/${id}`)
      .set('Authorization', `Bearer ${fixture.tokens.admin}`)
      .send({ name: 'D2 renamed', config: { channels: ['updated'] } })
      .expect(200);
    expectNoCanaries(response.text, fixture.canaries);
    const after = await fixture.stored(id);
    expect(after.authConfig).toEqual(before.authConfig);
    expect(after.config.webhookUrl).toBe(before.config.webhookUrl);
    await request(app.getHttpServer() as App)
      .put(`/api/integrations/${id}`)
      .set('Authorization', `Bearer ${fixture.tokens.admin}`)
      .send({ authConfig: { type: 'oauth', scopes: ['read'] } })
      .expect(200);
    expect((await fixture.stored(id)).authConfig).toEqual({
      ...before.authConfig,
      scopes: ['read'],
    });
  });
  it('preserves omitted operational settings when the UI saves its public configuration', async () => {
    const payload = fixture.payload();
    const created = await request(app.getHttpServer() as App)
      .post('/api/integrations')
      .set('Authorization', `Bearer ${fixture.tokens.admin}`)
      .send({
        ...payload,
        config: {
          ...payload.config,
          jiraUrl: `https://example.invalid/${fixture.canaries.url}`,
          notificationChannel: 'retained-notification-channel',
          defaultChannel: 'retained-default-channel',
          defaultProjectId: fixture.a1.id,
        },
      })
      .expect(201);
    const createdId = (created.body as { data: { id: string } }).data.id;
    const before = await fixture.stored(createdId);
    const loaded = await request(app.getHttpServer() as App)
      .get(`/api/integrations/${createdId}`)
      .set('Authorization', `Bearer ${fixture.tokens.admin}`)
      .expect(200);
    const config = (
      loaded.body as { data: { config: Record<string, unknown> } }
    ).data.config;
    const saved = await request(app.getHttpServer() as App)
      .put(`/api/integrations/${createdId}`)
      .set('Authorization', `Bearer ${fixture.tokens.admin}`)
      .send({
        name: 'UI roundtrip',
        config: { ...config, channels: ['roundtrip-updated'] },
      })
      .expect(200);
    expectNoCanaries(
      { loaded: loaded.body as unknown, saved: saved.body as unknown },
      fixture.canaries,
    );
    const after = await fixture.stored(createdId);
    expect(after.config).toEqual({
      ...before.config,
      channels: ['roundtrip-updated'],
    });
    expect(after.authConfig).toEqual(before.authConfig);
  });
  it('redacts live invitation token paths in stateful CSRF denial diagnostics', async () => {
    const invitation = await fixture.db
      .getRepository(OrganizationInvitation)
      .save({
        organizationId: fixture.admin.organization.id,
        invitedById: fixture.admin.user.id,
        email: 'd2-csrf@example.invalid',
        token: `${fixture.canaries.state}-csrf`,
        role: 'Developer',
        expiresAt: new Date(Date.now() + 3600000),
      });
    const logs: unknown[] = [];
    const spies = (['warn', 'error'] as const).map((level) =>
      jest
        .spyOn(Logger.prototype, level)
        .mockImplementation((...args: unknown[]) => {
          logs.push(args);
        }),
    );
    try {
      const response = await request(app.getHttpServer() as App)
        .post(`/invites/${invitation.token}/accept`)
        .set('Authorization', `bearer ${fixture.tokens.admin}`)
        .send({})
        .expect(403);
      expect(JSON.stringify(logs)).toContain('CSRF BLOCKED');
      expectNoCanaries(
        { response: response.body as unknown, logs },
        fixture.canaries,
      );
      const after = await fixture.db
        .getRepository(OrganizationInvitation)
        .findOneByOrFail({ id: invitation.id });
      expect(after.token).toBe(invitation.token);
      expect(after.status).toBe(invitation.status);
    } finally {
      spies.forEach((spy) => spy.mockRestore());
    }
  });
  it('denies same-tenant insufficient-role writes before credential replacement', async () => {
    const before = await fixture.stored(id);
    await request(app.getHttpServer() as App)
      .put(`/api/integrations/${id}`)
      .set('Authorization', `Bearer ${fixture.tokens.other}`)
      .send({ authConfig: fixture.payload().authConfig })
      .expect(403);
    expect((await fixture.stored(id)).authConfig).toEqual(before.authConfig);
  });
  it('denies foreign-tenant credential retrieval and mutation', async () => {
    const response = await request(app.getHttpServer() as App)
      .get(`/api/integrations/${id}`)
      .set('Authorization', `Bearer ${fixture.tokens.foreign}`);
    expect([403, 404]).toContain(response.status);
    expectNoCanaries(response.text, fixture.canaries);
    await request(app.getHttpServer() as App)
      .put(`/api/integrations/${id}`)
      .set('Authorization', `Bearer ${fixture.tokens.foreign}`)
      .send({ name: 'foreign replacement' })
      .expect(403);
    expect((await fixture.stored(id)).name).toBe('D2 renamed');
  });
  it('rejects malformed credential input without echoing submitted values', async () => {
    const response = await request(app.getHttpServer() as App)
      .post('/api/integrations')
      .set('Authorization', `Bearer ${fixture.tokens.admin}`)
      .send({
        ...fixture.payload(),
        authConfig: {
          type: 'oauth',
          accessToken: { nested: fixture.canaries.failure },
        },
      })
      .expect(400);
    expectNoCanaries(response.text, fixture.canaries);
  });
  it('sanitizes actual provider connection failures in responses, logs and persisted health', async () => {
    const logs: unknown[] = [];
    const spies = (['warn', 'error'] as const).map((level) =>
      jest
        .spyOn(Logger.prototype, level)
        .mockImplementation((...args: unknown[]) => {
          logs.push(args);
        }),
    );
    const original = global.fetch;
    let attempts = 0;
    global.fetch = () => {
      attempts++;
      return Promise.reject(
        Object.assign(new Error(fixture.canaries.failure), {
          code: 'ECONNRESET',
          cause: { headers: { Authorization: fixture.canaries.accessToken } },
        }),
      );
    };
    try {
      const response = await request(app.getHttpServer() as App)
        .post(`/api/integrations/${id}/test`)
        .set('Authorization', `Bearer ${fixture.tokens.admin}`)
        .send({})
        .expect(201);
      expect(response.body).toMatchObject({ data: { connected: false } });
      expect(attempts).toBe(4);
      expect(JSON.stringify(logs)).toContain('retrying');
      const health = await request(app.getHttpServer() as App)
        .get(`/api/integrations/${id}/health?code=${fixture.canaries.code}`)
        .set('Authorization', `Bearer ${fixture.tokens.lead}`)
        .expect(200);
      expectNoCanaries(
        {
          health: health.body as unknown,
          logs,
          storedError: (await fixture.stored(id)).lastErrorMessage,
        },
        fixture.canaries,
      );
    } finally {
      global.fetch = original;
      spies.forEach((spy) => spy.mockRestore());
    }
  });
  it('sanitizes real credential INSERT failure and rolls back without storing a row', async () => {
    const logs: unknown[] = [];
    const spy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation((...args: unknown[]) => {
        logs.push(args);
      });
    await fixture.db.query<unknown>(
      "ALTER TABLE integrations ADD CONSTRAINT d2_fixture_credential_failure CHECK (name NOT LIKE 'd2-fault-%')",
    );
    try {
      const name = `d2-fault-${fixture.canaries.failure}`;
      const response = await request(app.getHttpServer() as App)
        .post('/api/integrations')
        .set('Authorization', `Bearer ${fixture.tokens.admin}`)
        .send({ ...fixture.payload(), name })
        .expect(500);
      expectNoCanaries(
        { response: response.body as unknown, logs },
        fixture.canaries,
      );
      const rows = await fixture.db.query<unknown[]>(
        'SELECT id FROM integrations WHERE name=$1',
        [name],
      );
      expect(rows).toHaveLength(0);
    } finally {
      await fixture.db.query<unknown>(
        'ALTER TABLE integrations DROP CONSTRAINT d2_fixture_credential_failure',
      );
      spy.mockRestore();
    }
  });
  it('bounds historical health and sync diagnostics before their actual HTTP release', async () => {
    const before = await fixture.stored(id);
    await fixture.db.query<unknown>(
      'UPDATE integrations SET "lastErrorMessage"=$2,config=$3 WHERE id=$1',
      [
        id,
        fixture.canaries.failure,
        JSON.stringify({
          ...before.config,
          syncSettings: { frequency: fixture.canaries.failure },
        }),
      ],
    );
    await fixture.db.getRepository(SyncLog).save({
      integrationId: id,
      operation: SyncOperation.MANUAL_SYNC,
      status: SyncStatus.FAILED,
      startedAt: new Date(),
      error: fixture.canaries.failure,
      details: {
        recordsProcessed: 1,
        errorsCount: fixture.canaries.failure as unknown as number,
        metadata: { private: fixture.canaries.failure },
        errors: [{ message: fixture.canaries.failure, timestamp: new Date() }],
      },
    });
    try {
      for (const suffix of ['health', 'logs']) {
        const response = await request(app.getHttpServer() as App)
          .get(`/api/integrations/${id}/${suffix}`)
          .set('Authorization', `Bearer ${fixture.tokens.lead}`)
          .expect(200);
        expectNoCanaries(response.text, fixture.canaries);
      }
    } finally {
      await fixture.db.getRepository(Integration).update(id, {
        config: before.config,
        lastErrorMessage: before.lastErrorMessage,
      });
    }
  });
  it('keeps all SAML private configuration unavailable without changing the stored row', async () => {
    const saved = await fixture.db.getRepository(SAMLConfig).save({
      name: 'D2 synthetic SAML',
      provider: SAMLProvider.CUSTOM,
      entryPoint: 'https://example.invalid/sso',
      issuer: 'synthetic',
      cert: 'synthetic-public-cert',
      privateKey: fixture.canaries.privateKey,
      privateCert: fixture.canaries.privateKey,
      organizationId: fixture.lead.organization.id,
    });
    for (const path of [
      '/auth/saml/configs',
      '/auth/saml/active-config',
      '/auth/saml/configs/synthetic/metadata',
    ]) {
      const response = await request(app.getHttpServer() as App)
        .get(path)
        .set('Authorization', `Bearer ${fixture.tokens.admin}`)
        .expect(503);
      expectNoCanaries(response.body, fixture.canaries);
    }
    expect(
      (
        await fixture.db
          .getRepository(SAMLConfig)
          .findOneByOrFail({ id: saved.id })
      ).privateKey,
    ).toBe(fixture.canaries.privateKey);
  });
  it('keeps encrypted credentials internally usable after response mapping', async () => {
    const stored = await fixture.stored(id);
    const service = app.get(IntegrationService);
    expect(service.getAccessToken(stored)).toBe(fixture.canaries.accessToken);
    expect(service.getRefreshToken(stored)).toBe(fixture.canaries.refreshToken);
    const role = await app
      .get(DataSource)
      .query<Array<{ role: string }>>('SELECT current_user role');
    expect(role[0].role).toBe('zenith_c2_app');
  });
  it('does not use disabled or missing credentials and retains their diagnostic metadata', async () => {
    const before = await fixture.stored(id);
    const provider = jest.spyOn(global, 'fetch');
    try {
      for (const patch of [
        { isActive: false },
        { isActive: true, authConfig: { type: 'oauth' as const } },
      ]) {
        await fixture.db.getRepository(Integration).update(id, patch);
        const response = await request(app.getHttpServer() as App)
          .post(`/api/integrations/${id}/test`)
          .set('Authorization', `Bearer ${fixture.tokens.admin}`)
          .send({})
          .expect(201);
        expect(response.body).toMatchObject({ data: { connected: false } });
        expectNoCanaries(response.text, fixture.canaries);
      }
      expect(provider).not.toHaveBeenCalled();
      expect((await fixture.stored(id)).authConfig).toEqual({ type: 'oauth' });
    } finally {
      provider.mockRestore();
      await fixture.db.getRepository(Integration).update(id, {
        authConfig: before.authConfig,
        isActive: before.isActive,
      });
    }
  });
  it('projects webhook metadata and historical logs and fails closed on revocation and authority outage', async () => {
    const row = await fixture.db.getRepository(Webhook).save({
      projectId: fixture.a1.id,
      url: `https://example.invalid/${fixture.canaries.url}`,
      secret: fixture.canaries.webhookSecret,
      events: ['issue.created'],
    });
    await fixture.db.getRepository(WebhookLog).save({
      webhookId: row.id,
      event: 'issue.created',
      payload: { arbitrary: fixture.canaries.failure },
      responseBody: fixture.canaries.failure,
      responseStatus: 502,
    });
    const get = (path: string, token = fixture.tokens.lead) =>
      request(app.getHttpServer() as App)
        .get(path)
        .set('Authorization', `Bearer ${token}`);
    for (const path of [
      `/projects/${fixture.a1.id}/webhooks`,
      `/webhooks/${row.id}`,
      `/webhooks/${row.id}/logs`,
    ]) {
      const response = await get(path).expect(200);
      expectNoCanaries(response.text, fixture.canaries);
      expect(response.text).not.toMatch(
        /"(?:secret|url|payload|responseBody)":/,
      );
      await get(path, fixture.tokens.foreign).expect(403);
    }
    await fixture.db.query<unknown>(
      'DELETE FROM project_members WHERE "projectId"=$1 AND "userId"=$2',
      [fixture.a1.id, fixture.lead.user.id],
    );
    try {
      await get(`/webhooks/${row.id}`).expect(403);
    } finally {
      await fixture.db.query<unknown>(
        'INSERT INTO project_members ("projectId","userId","roleName","roleId") VALUES ($1,$2,$3,$4)',
        [
          fixture.a1.id,
          fixture.lead.user.id,
          ProjectRole.PROJECT_LEAD,
          fixture.roleId(ProjectRole.PROJECT_LEAD),
        ],
      );
    }
    await fixture.db.query<unknown>(
      'REVOKE SELECT ON project_members FROM zenith_c2_app',
    );
    try {
      const response = await get(`/webhooks/${row.id}`).expect(503);
      expectNoCanaries(response.text, fixture.canaries);
    } finally {
      await fixture.db.query<unknown>(
        'GRANT SELECT ON project_members TO zenith_c2_app',
      );
    }
    expect(
      (await fixture.db.getRepository(Webhook).findOneByOrFail({ id: row.id }))
        .secret,
    ).toBe(row.secret);
  });
  it('projects actual user and invitation readers without tokens or authentication relations', async () => {
    const users = fixture.db.getRepository(User);
    const before = await users
      .createQueryBuilder('user')
      .addSelect(['user.emailVerificationToken', 'user.hashedRefreshToken'])
      .where('user.id = :id', { id: fixture.lead.user.id })
      .getOneOrFail();
    await users.update(before.id, {
      emailVerificationToken: fixture.canaries.code,
      hashedRefreshToken: fixture.canaries.refreshToken,
    });
    const invitation = await fixture.db
      .getRepository(OrganizationInvitation)
      .save({
        organizationId: fixture.lead.organization.id,
        invitedById: fixture.admin.user.id,
        email: 'd2-invited@example.invalid',
        token: fixture.canaries.state,
        role: 'Developer',
        expiresAt: new Date(Date.now() + 3600000),
      });
    await fixture.db.getRepository(Invite).save({
      projectId: fixture.a1.id,
      inviterId: fixture.lead.user.id,
      inviteeId: fixture.other.user.id,
      inviteeEmail: fixture.other.user.email,
      role: 'Developer',
      token: fixture.canaries.privateKey,
      expiresAt: new Date(Date.now() + 3600000),
    });
    const [readerRole] = await fixture.db.query<Array<{ id: string }>>(
      'INSERT INTO roles (name,"organizationId","parentRoleId","isSystemRole") VALUES ($1,$2,$3,false) RETURNING id',
      [
        `D2 invitation reader ${id}`,
        fixture.lead.organization.id,
        fixture.roleId(ProjectRole.PROJECT_LEAD),
      ],
    );
    await fixture.db.query<unknown>(
      'INSERT INTO permissions (resource,action,description) VALUES ($1,$2,$3) ON CONFLICT (resource,action) DO NOTHING',
      ['invites', 'view', 'Synthetic D2 reader fixture'],
    );
    await fixture.db.query<unknown>(
      'INSERT INTO role_permissions ("roleId","permissionId") SELECT $1,id FROM permissions WHERE resource=$2 AND action=$3',
      [readerRole.id, 'invites', 'view'],
    );
    await fixture.db.query<unknown>(
      'UPDATE project_members SET "roleId"=$3 WHERE "projectId"=$1 AND "userId"=$2',
      [fixture.a1.id, fixture.lead.user.id, readerRole.id],
    );
    try {
      for (const path of [
        '/users',
        `/users/${before.id}`,
        `/organizations/${fixture.lead.organization.id}/invites`,
        `/projects/${fixture.a1.id}/invites`,
      ]) {
        const response = await request(app.getHttpServer() as App)
          .get(path)
          .set(
            'Authorization',
            `Bearer ${path.startsWith('/projects/') ? fixture.tokens.lead : fixture.tokens.admin}`,
          )
          .expect(200);
        expectNoCanaries(response.text, fixture.canaries);
        expect(response.text).not.toMatch(
          /"(?:token|passwordHash|hashedRefreshToken|emailVerificationToken)":/,
        );
      }
      const projected = await withTenantScope(app, fixture.admin.user, () =>
        app.get(OrganizationsController).validateInvite(invitation.token),
      );
      expect(projected.id).toBe(invitation.id);
      expectNoCanaries(projected, fixture.canaries);
      // The inherited public pre-tenant lookup has no C2 invitation admission capability.
      const publicLookup = await request(app.getHttpServer() as App)
        .get(`/invites/${invitation.token}`)
        .expect(404);
      expectNoCanaries(publicLookup.text, fixture.canaries);
      expect(
        (
          await fixture.db
            .getRepository(OrganizationInvitation)
            .findOneByOrFail({ id: invitation.id })
        ).token,
      ).toBe(invitation.token);
    } finally {
      await fixture.db.query<unknown>(
        'UPDATE project_members SET "roleId"=$3 WHERE "projectId"=$1 AND "userId"=$2',
        [
          fixture.a1.id,
          fixture.lead.user.id,
          fixture.roleId(ProjectRole.PROJECT_LEAD),
        ],
      );
      await users.update(before.id, {
        emailVerificationToken: before.emailVerificationToken,
        hashedRefreshToken: before.hashedRefreshToken,
      });
    }
  });
});
