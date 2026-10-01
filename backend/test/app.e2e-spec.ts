import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { createApplication, login, seedIdentity } from './harness/application';

describe('Actual application admission (E2E)', () => {
  let app: NestExpressApplication;
  beforeAll(async () => {
    app = await createApplication();
  });
  afterAll(async () => {
    await app?.close();
  });

  it('rejects anonymous access to the protected root', async () => {
    const response = await request(app.getHttpServer() as App)
      .get('/')
      .expect(401);
    expect(response.body).toHaveProperty('statusCode', 401);
    expect(response.text).not.toContain('Hello World!');
  });
  it('admits a real login credential through the global guard and preserves root output', async () => {
    const identity = await seedIdentity(app);
    const token = await login(app, identity);
    const response = await request(app.getHttpServer() as App)
      .get('/')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(response.body).toMatchObject({
      success: true,
      data: 'Hello World!',
    });
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });
});
