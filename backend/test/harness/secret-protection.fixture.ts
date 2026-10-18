import { randomBytes } from 'crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import type { App } from 'supertest/types';
import { targetFixture } from './target-authorization.fixture';
import { Integration } from '../../src/integrations/entities/integration.entity';
import { DataSource } from 'typeorm';
import { withTenantScope } from './application';

export async function secretFixture(app: NestExpressApplication) {
  const fixture = await targetFixture(app);
  const login = async (identity: typeof fixture.admin, suffix: number) => {
    const response = await request(app.getHttpServer() as App)
      .post('/auth/login')
      .set('X-Forwarded-For', `198.51.100.${suffix}`)
      .send({ email: identity.user.email, password: identity.password })
      .expect(201);
    return (response.body as { data: { access_token: string } }).data
      .access_token;
  };
  const tokens = {
    admin: await login(fixture.admin, 201),
    lead: await login(fixture.lead, 202),
    foreign: await login(fixture.foreign, 203),
    other: await login(fixture.other, 204),
  };
  const canaries = Object.fromEntries(
    [
      'accessToken',
      'refreshToken',
      'clientSecret',
      'apiKey',
      'webhookSecret',
      'url',
      'failure',
      'privateKey',
      'code',
      'state',
    ].map((field) => [field, randomBytes(32).toString('base64url')]),
  ) as Record<
    | 'accessToken'
    | 'refreshToken'
    | 'clientSecret'
    | 'apiKey'
    | 'webhookSecret'
    | 'url'
    | 'failure'
    | 'privateKey'
    | 'code'
    | 'state',
    string
  >;
  const payload = () => ({
    name: 'D2 synthetic integration',
    type: 'github',
    config: {
      channels: ['approved-channel'],
      webhookUrl: `https://example.invalid/${canaries.url}`,
    },
    authConfig: {
      type: 'oauth',
      accessToken: canaries.accessToken,
      refreshToken: canaries.refreshToken,
      clientSecret: canaries.clientSecret,
      apiKey: canaries.apiKey,
      webhookSecret: canaries.webhookSecret,
    },
  });
  const create = async () => {
    const response = await request(app.getHttpServer() as App)
      .post('/api/integrations')
      .set('Authorization', `Bearer ${tokens.admin}`)
      .send(payload())
      .expect(201);
    return (response.body as { data: { id: string } }).data.id;
  };
  const stored = (id: string) =>
    withTenantScope(app, fixture.admin.user, () =>
      app.get(DataSource).getRepository(Integration).findOneByOrFail({ id }),
    );
  return { ...fixture, tokens, canaries, payload, create, stored };
}

export function expectNoCanaries(
  value: unknown,
  canaries: Record<string, string>,
) {
  const serialized = typeof value === 'string' ? value : JSON.stringify(value);
  for (const canary of Object.values(canaries)) {
    expect(serialized.includes(canary)).toBe(false);
    expect(serialized.includes(encodeURIComponent(canary))).toBe(false);
    expect(serialized.includes(Buffer.from(canary).toString('base64'))).toBe(
      false,
    );
  }
}
