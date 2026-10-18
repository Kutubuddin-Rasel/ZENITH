import { instanceToPlain } from 'class-transformer';
import { randomBytes } from 'crypto';
import { Integration, IntegrationType } from '../entities/integration.entity';
import {
  publicIntegrationConfig,
  toIntegrationResponse,
  toSyncLogResponse,
} from './integration-response.dto';
import { SyncLog } from '../entities/sync-log.entity';
import { safeStoredOutput } from '../../common/serialization/public-view';
import { SAMLConfig } from '../../auth/entities/saml-config.entity';
import { User } from '../../users/entities/user.entity';
import { Webhook } from '../../webhooks/entities/webhook.entity';

describe('D2 explicit public credential representations', () => {
  const canary = randomBytes(32).toString('base64url');
  const integration = Object.assign(new Integration(), {
    id: 'synthetic',
    name: 'Configured',
    type: IntegrationType.GITHUB,
    authConfig: {
      type: 'oauth',
      accessToken: canary,
      refreshToken: canary,
      clientSecret: canary,
      apiKey: canary,
      webhookSecret: canary,
    },
    encryptedAccessToken: canary,
    encryptedRefreshToken: canary,
    config: {
      webhookUrl: `https://example.invalid/${canary}`,
      channels: ['approved'],
      unknown: canary,
      syncSettings: {
        enabled: true,
        frequency: 'daily',
        batchSize: 10,
        nested: canary,
      },
    },
    lastErrorMessage: canary,
    futurePrivateField: canary,
  });
  it.each([
    ['direct JSON', () => JSON.parse(JSON.stringify(integration)) as unknown],
    ['class transformation', () => instanceToPlain(integration)],
    ['transport spread', () => toIntegrationResponse({ ...integration })],
    [
      'unexpected spread through transport and JSON',
      () =>
        JSON.parse(
          JSON.stringify(safeStoredOutput({ ...integration })),
        ) as unknown,
    ],
    [
      'unexpected spread through global transport',
      () => safeStoredOutput({ nested: [{ ...integration }] }),
    ],
    ['nested relation', () => instanceToPlain({ nested: integration })],
    [
      'array and pagination',
      () => instanceToPlain({ data: [integration], total: 1 }),
    ],
  ])('excludes private material from %s', (_name, release) => {
    const result = release();
    expect(JSON.stringify(result)).not.toContain(canary);
    expect(JSON.stringify(result)).toContain('Configured');
    expect(JSON.stringify(result)).not.toContain('authConfig');
    expect(integration.authConfig.accessToken).toBe(canary);
  });
  it('drops accidental SDK credentials in nested plain output without suppressing ordinary metadata', () => {
    const value = safeStoredOutput({
      id: 'safe',
      nested: [
        {
          access_token: canary,
          refresh_token: canary,
          client_secret: canary,
          authConfig: integration.authConfig,
        },
      ],
    });
    expect(value).toEqual({ id: 'safe', nested: [{}] });
    expect(safeStoredOutput({ access_token: canary }, true)).toEqual({
      access_token: canary,
    });
  });
  it('never releases historical sync error bodies or opaque metadata', () => {
    const row = Object.assign(new SyncLog(), {
      id: 'safe',
      error: canary,
      details: {
        recordsProcessed: 1,
        errorsCount: { private: canary },
        metadata: { provider: canary },
        errors: [{ message: canary }],
      },
    });
    expect(JSON.stringify(toSyncLogResponse(row))).not.toContain(canary);
    expect(toSyncLogResponse(row).details?.recordsProcessed).toBe(1);
  });
  it('bounds historical JSON sync frequencies without coercing provider objects', () => {
    expect(
      publicIntegrationConfig({
        syncSettings: { enabled: true, frequency: { toString: null } },
      }),
    ).toEqual({
      syncSettings: { enabled: true, frequency: 'daily', batchSize: 1 },
    });
  });
  it('separates public SAML certificate metadata from private configuration without activating SAML', () => {
    const row = Object.assign(new SAMLConfig(), {
      cert: 'synthetic-public-certificate',
      privateCert: canary,
      privateKey: canary,
      metadata: canary,
    });
    expect(instanceToPlain(row)).toMatchObject({
      cert: 'synthetic-public-certificate',
    });
    expect(JSON.stringify(row)).not.toContain(canary);
  });
  it('protects nested stored users and webhook models', () => {
    const user = Object.assign(new User(), {
      id: 'safe',
      name: 'Reader',
      passwordHash: canary,
      hashedRefreshToken: canary,
      emailVerificationToken: canary,
    });
    const webhook = Object.assign(new Webhook(), {
      id: 'safe',
      secret: canary,
      url: `https://example.invalid/${canary}`,
    });
    expect(JSON.stringify({ user, webhook })).not.toContain(canary);
    expect(JSON.stringify(instanceToPlain({ user, webhook }))).not.toContain(
      canary,
    );
  });
});
