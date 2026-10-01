import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { IntegrationType } from '../../src/integrations/entities/integration.entity';
import { createApplication, login, seedIdentity } from '../harness/application';

interface IntegrationResponse {
  id: string;
  name: string;
  type: IntegrationType;
  authConfig?: { accessToken?: string };
}
const payload = (type: IntegrationType, name: string) => ({
  type,
  name,
  config: {},
  authConfig: { type: 'oauth', accessToken: 'synthetic-a3-provider-canary' },
});

describe('Integration Creation Flow (actual application E2E; no provider calls)', () => {
  let app: NestExpressApplication;
  let authToken: string;
  beforeAll(async () => {
    app = await createApplication();
    // Existing create route requires SuperAdmin. This does not certify member access.
    authToken = await login(app, await seedIdentity(app, true));
  });
  afterAll(async () => {
    await app?.close();
  });

  it('creates a configured integration without returning its credential', async () => {
    const response = await request(app.getHttpServer() as App)
      .post('/api/integrations')
      .set('Authorization', `Bearer ${authToken}`)
      .send(payload(IntegrationType.GITHUB, 'Synthetic GitHub Integration'))
      .expect(201);
    const body = (response.body as { data: IntegrationResponse }).data;
    expect(body.id).toEqual(expect.any(String));
    expect(body.name).toBe('Synthetic GitHub Integration');
    expect(body.type).toBe(IntegrationType.GITHUB);
    // Retain the existing redaction assertion; do not relax it to make green.
    expect(body.authConfig?.accessToken).toBeUndefined();
    expect(response.text).not.toContain('synthetic-a3-provider-canary');
  });
  it('reads the created integration through authenticated tenant context', async () => {
    const created = await request(app.getHttpServer() as App)
      .post('/api/integrations')
      .set('Authorization', `Bearer ${authToken}`)
      .send(payload(IntegrationType.SLACK, 'Synthetic Slack Integration'))
      .expect(201);
    const id = (created.body as { data: IntegrationResponse }).data.id;
    const response = await request(app.getHttpServer() as App)
      .get(`/api/integrations/${id}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);
    expect(response.body).toMatchObject({
      data: { id, name: 'Synthetic Slack Integration' },
    });
  });
  it('denies ordinary authenticated members the administrative create operation', async () => {
    const token = await login(app, await seedIdentity(app));
    const response = await request(app.getHttpServer() as App)
      .post('/api/integrations')
      .set('Authorization', `Bearer ${token}`)
      .send(payload(IntegrationType.GITHUB, 'Must not create'))
      .expect(403);
    expect(response.body).toHaveProperty('statusCode', 403);
  });
});
