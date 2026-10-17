import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { createApplication, login, seedIdentity } from '../harness/application';

describe('OAuth admission (actual application E2E; no token exchange)', () => {
  let app: NestExpressApplication;
  let token: string;
  beforeAll(async () => {
    app = await createApplication();
    // Integration creation requires the existing current administrator authority.
    token = await login(app, await seedIdentity(app, true));
  });
  afterAll(async () => {
    await app?.close();
  });

  it('preserves the authenticated authorization redirect contract', async () => {
    // Supertest does not follow the redirect or contact the provider.
    const response = await request(app.getHttpServer() as App)
      .get('/api/integrations/oauth/github/authorize')
      .set('Authorization', `Bearer ${token}`)
      .expect(302);
    expect(response.header.location).toContain(
      'github.com/login/oauth/authorize',
    );
    expect(response.header.location).toContain('client_id=synthetic-a3-github');
    expect(response.header.location).toContain('state=');
  });
  it('rejects an incomplete callback before any provider exchange', async () => {
    const response = await request(app.getHttpServer() as App)
      .get('/api/integrations/oauth/github/callback')
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
    expect(response.body).toMatchObject({
      statusCode: 400,
      message: 'Missing code or state parameter',
    });
  });
});
