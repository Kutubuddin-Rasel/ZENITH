import { NestExpressApplication } from '@nestjs/platform-express';
import { NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { getQueueToken } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { randomBytes } from 'crypto';
import * as request from 'supertest';
import type { App } from 'supertest/types';
import { createApplication, withTenantScope } from '../harness/application';
import { closeSetupDatabase } from '../harness/setup-database';
import {
  secretFixture,
  expectNoCanaries,
} from '../harness/secret-protection.fixture';
import { ENCRYPTION_SERVICE_TOKEN } from '../../src/common/constants/encryption.tokens';
import type { IEncryptionService } from '../../src/common/interfaces/encryption.interfaces';
import { EncryptionService } from '../../src/common/services/encryption.service';
import { Integration } from '../../src/integrations/entities/integration.entity';
import { IntegrationService } from '../../src/integrations/services/integration.service';
import { TokenManagerService } from '../../src/integrations/services/token-manager.service';
import { OAuthService } from '../../src/integrations/services/oauth.service';
import { SymmetricCipher } from '../../src/encryption/interfaces/encryption.interfaces';
import { EMAIL_DISPATCH_TOKEN, EMAIL_TRANSPORT_TOKEN } from '../../src/email';
import type {
  IEmailDispatch,
  IEmailTransport,
  ProtectedEmailJobData,
} from '../../src/email';

describe('D2 migrated persistence, compatibility and real queue diagnostics', () => {
  let app: NestExpressApplication;
  let fixture: Awaited<ReturnType<typeof secretFixture>>;
  let id: string;
  beforeAll(async () => {
    const master = process.env.ENCRYPTION_MASTER_KEY;
    delete process.env.ENCRYPTION_MASTER_KEY;
    try {
      app = await createApplication();
    } finally {
      process.env.ENCRYPTION_MASTER_KEY = master;
    }
    fixture = await secretFixture(app);
    id = await fixture.create();
  });
  afterAll(async () => {
    jest.restoreAllMocks();
    await closeSetupDatabase(app);
    await app?.close();
  });

  it('persists all supported credential fields encrypted and permits scoped internal compatible reads', async () => {
    const row = await fixture.stored(id);
    const encryption = app.get<IEncryptionService>(ENCRYPTION_SERVICE_TOKEN);
    for (const field of [
      'accessToken',
      'refreshToken',
      'clientSecret',
      'apiKey',
      'webhookSecret',
    ] as const) {
      expect(row.authConfig[field]).not.toBe(fixture.canaries[field]);
      expect(encryption.decrypt(row.authConfig[field]!)).toBe(
        fixture.canaries[field],
      );
    }
    const fresh = new EncryptionService(
      new ConfigService({ ENCRYPTION_KEY: process.env.ENCRYPTION_KEY }),
    );
    fresh.onModuleInit();
    expect(fresh.decrypt(row.authConfig.accessToken!)).toBe(
      fixture.canaries.accessToken,
    );
    const wrong = new EncryptionService(
      new ConfigService({ ENCRYPTION_KEY: 'ef'.repeat(32) }),
    );
    wrong.onModuleInit();
    expect(() => wrong.decrypt(row.authConfig.accessToken!)).toThrow(
      'Credential decryption failed',
    );
  });
  it('keeps a corrupted stored credential unchanged and refuses to use it as plaintext', async () => {
    const row = await fixture.stored(id);
    const broken = randomBytes(24).toString('base64url');
    await fixture.db
      .getRepository(Integration)
      .update(id, { authConfig: { ...row.authConfig, accessToken: broken } });
    try {
      expect(
        app.get(IntegrationService).getAccessToken(await fixture.stored(id)),
      ).toBeNull();
      await expect(
        withTenantScope(app, fixture.admin.user, () =>
          app.get(TokenManagerService).executeWithTokenRefresh(id, () => {
            throw new Error('Provider must not run');
          }),
        ),
      ).rejects.toThrow('No access token');
      expect((await fixture.stored(id)).authConfig.accessToken).toBe(broken);
    } finally {
      await fixture.db
        .getRepository(Integration)
        .update(id, { authConfig: row.authConfig });
    }
  });
  it('does not overwrite persisted refreshed credentials with stale health state', async () => {
    const row = await fixture.stored(id);
    await fixture.db.getRepository(Integration).update(id, {
      authConfig: {
        ...row.authConfig,
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    const access = randomBytes(32).toString('base64url'),
      refresh = randomBytes(32).toString('base64url');
    const exchange = jest
      .spyOn(app.get(OAuthService), 'refreshAccessToken')
      .mockResolvedValue({
        access_token: access,
        refresh_token: refresh,
        token_type: 'bearer',
        expires_in: 3600,
      });
    try {
      const observed = await withTenantScope(app, fixture.admin.user, () =>
        app
          .get(TokenManagerService)
          .executeWithTokenRefresh(id, (value) => Promise.resolve(value)),
      );
      expect(observed).toBe(access);
      const current = await fixture.stored(id);
      const encryption = app.get<IEncryptionService>(ENCRYPTION_SERVICE_TOKEN);
      expect(encryption.decrypt(current.authConfig.accessToken!)).toBe(access);
      expect(encryption.decrypt(current.authConfig.refreshToken!)).toBe(
        refresh,
      );
      expect(current.authConfig.clientSecret).toBe(row.authConfig.clientSecret);
    } finally {
      exchange.mockRestore();
      await fixture.db
        .getRepository(Integration)
        .update(id, { authConfig: row.authConfig });
    }
  });
  it('does not admit cross-tenant direct repository credential lookup', async () => {
    const row = await withTenantScope(app, fixture.foreign.user, () =>
      app.get(DataSource).getRepository(Integration).findOneBy({ id }),
    );
    expect(row).toBeNull();
    await expect(
      withTenantScope(app, fixture.foreign.user, () =>
        app
          .get(IntegrationService)
          .getIntegration(id, fixture.foreign.organization.id),
      ),
    ).rejects.toThrow(NotFoundException);
  });
  it('stores only protected account links in actual Redis and decrypts only for the permitted local transport', async () => {
    const clear = randomBytes(32).toString('base64url');
    const recipient = `d2-${randomBytes(6).toString('hex')}@example.invalid`;
    const transport = app.get<IEmailTransport>(EMAIL_TRANSPORT_TOKEN);
    const delivered: string[] = [];
    const send = jest
      .spyOn(transport, 'deliver')
      .mockImplementation((message) => {
        if (message.to === recipient) delivered.push(message.html);
        return Promise.resolve({
          messageId: 'd2-synthetic-local-receipt',
          recipient: message.to,
          sentAt: new Date().toISOString(),
        });
      });
    const queue = app.get<Queue<ProtectedEmailJobData>>(getQueueToken('email'));
    try {
      await app.get<IEmailDispatch>(EMAIL_DISPATCH_TOKEN).sendTokenLink({
        to: recipient,
        purpose: 'email-verification',
        link: `http://localhost:3000/verify?token=${clear}`,
        expiresIn: '1 hour',
      });
      const deadline = Date.now() + 10000;
      while (!delivered.length && Date.now() < deadline)
        await new Promise((resolve) => setTimeout(resolve, 25));
      expect(delivered).toHaveLength(1);
      expect(delivered[0].includes(clear)).toBe(true);
      const jobs = await queue.getJobs([
        'completed',
        'failed',
        'active',
        'waiting',
        'delayed',
      ]);
      const job = jobs.find((candidate) => candidate.data.to === recipient);
      expect(job).toBeDefined();
      expect(JSON.stringify(job!.data).includes(clear)).toBe(false);
      expect(job!.data).not.toHaveProperty('link');
      expect(job!.data).toHaveProperty('encryptedLink');
      expectNoCanaries(
        {
          failedReason: job!.failedReason,
          stacktrace: job!.stacktrace,
          returnvalue: job!.returnvalue as unknown,
        },
        { clear },
      );
    } finally {
      send.mockRestore();
    }
  });
  it('persists safe BullMQ failure reasons and retry stacks for a secret-bearing provider failure', async () => {
    const clear = randomBytes(32).toString('base64url'),
      recipient = `d2-${randomBytes(6).toString('hex')}@example.invalid`;
    const transport = app.get<IEmailTransport>(EMAIL_TRANSPORT_TOKEN);
    const send = jest
      .spyOn(transport, 'deliver')
      .mockRejectedValue(
        Object.assign(new Error(clear), { cause: { Authorization: clear } }),
      );
    const queue = app.get<Queue<ProtectedEmailJobData>>(getQueueToken('email'));
    try {
      await app.get<IEmailDispatch>(EMAIL_DISPATCH_TOKEN).sendInvitation({
        to: recipient,
        inviteLink: `http://localhost:3000/invite/${clear}`,
        inviterName: 'Synthetic inviter',
        orgName: 'Synthetic org',
      });
      let failed: Job<ProtectedEmailJobData, unknown> | undefined;
      const deadline = Date.now() + 15000;
      while (!failed && Date.now() < deadline) {
        failed = (await queue.getJobs(['failed'])).find(
          (candidate) => candidate.data.to === recipient,
        );
        if (!failed) await new Promise((resolve) => setTimeout(resolve, 25));
      }
      expect(failed).toBeDefined();
      expect(failed!.attemptsMade).toBe(3);
      expect(failed!.failedReason).toBe('ACCOUNT_EMAIL_DELIVERY_FAILED');
      expectNoCanaries(
        {
          data: failed!.data,
          reason: failed!.failedReason,
          stack: failed!.stacktrace,
        },
        { clear },
      );
      expect(failed!.data).not.toHaveProperty('inviteLink');
    } finally {
      send.mockRestore();
    }
  });
  it('keeps unrelated authentication available without a non-production master key and refuses dependent encryption', async () => {
    const response = await request(app.getHttpServer() as App)
      .post('/auth/login')
      .set('X-Forwarded-For', '198.51.100.211')
      .send({
        email: fixture.lead.user.email,
        password: fixture.lead.password,
      })
      .expect(201);
    expect(response.body).toHaveProperty('data.access_token');
    expect(() =>
      app.get(SymmetricCipher).encrypt(fixture.canaries.failure),
    ).toThrow('Encryption failed');
  });
});
