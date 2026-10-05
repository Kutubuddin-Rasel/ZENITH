import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource, DataSourceOptions } from 'typeorm';
import { existsSync } from 'fs';
import { join } from 'path';
import { randomUUID } from 'crypto';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { RedisIoAdapter } from '../../src/common/adapters/redis-io.adapter';
import { configureApplication } from '../../src/configure-application';
import { Organization } from '../../src/organizations/entities/organization.entity';
import { User } from '../../src/users/entities/user.entity';
import { PasswordService } from '../../src/auth/services/password.service';
import { fixtureUrl, requirePostgres, requireRedis } from './dependencies';

export async function createApplication(
  features: { webSockets?: boolean } = {},
): Promise<NestExpressApplication> {
  const database = fixtureUrl('TEST_DATABASE_URL');
  const redis = fixtureUrl('TEST_REDIS_URL');
  // Existing configuration loaders read .env. Never load an owner's ambient
  // provider/database credentials: fixtures.cjs creates a source-only snapshot.
  if (existsSync(join(process.cwd(), '.env')))
    throw new Error(
      'Use test:fixtures or a source-only checkout without .env.',
    );
  Object.assign(process.env, {
    DATABASE_HOST: database.hostname,
    DATABASE_PORT: database.port || '5432',
    DATABASE_USER: decodeURIComponent(database.username),
    DATABASE_PASS: decodeURIComponent(database.password),
    DATABASE_NAME: database.pathname.slice(1),
    REDIS_HOST: redis.hostname,
    REDIS_PORT: redis.port || '6379',
    REDIS_PASSWORD: decodeURIComponent(redis.password),
    REDIS_DB: redis.pathname.slice(1) || '0',
  });
  await requireRedis();
  await requirePostgres();
  // Import the actual application only after isolated targets are admitted.
  const { AppModule } = await import('../../src/app.module');
  const { createDatabaseConfig } =
    await import('../../src/database/config/database.config');
  const { autoLoadEntities: _auto, ...options } = createDatabaseConfig(
    new ConfigService(),
  );
  const db = new DataSource({
    ...options,
    entities: [join(__dirname, '../../src/**/*.entity.ts')],
    synchronize: false,
    migrationsRun: false,
    dropSchema: false,
  } as DataSourceOptions);
  let app: NestExpressApplication | undefined;
  let adapter: RedisIoAdapter | undefined;
  try {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      // Actual PostgreSQL DataSource, not a fake repository or security control.
      // Runtime test default synchronize is forbidden; schema is migration-owned.
      .overrideProvider(DataSource)
      .useFactory({ factory: () => db.initialize() })
      .compile();
    app = module.createNestApplication<NestExpressApplication>();
    configureApplication(app);
    if (features.webSockets) {
      adapter = new RedisIoAdapter(app, module.get(ConfigService));
      await adapter.connectToRedis();
      app.useWebSocketAdapter(adapter);
    }
    await app.init();
    return app;
  } catch (error) {
    try {
      await app?.close();
      if (!app && adapter) await adapter.close();
    } finally {
      if (db.isInitialized) await db.destroy();
    }
    throw error;
  }
}

export async function seedIdentity(
  app: NestExpressApplication,
  isSuperAdmin = false,
) {
  const db = app.get(DataSource);
  const organization = await db
    .getRepository(Organization)
    .save({ name: `Synthetic A3 ${randomUUID()}` });
  const password = 'Synthetic-A3-only-password-42!';
  const user = await db.getRepository(User).save({
    email: `a3-${randomUUID()}@example.invalid`,
    name: 'Synthetic A3',
    passwordHash: await app.get(PasswordService).hash(password),
    organizationId: organization.id,
    isSuperAdmin,
    isActive: true,
    emailVerified: true,
    passwordVersion: 3,
  });
  return { user, organization, password };
}

export async function login(
  app: NestExpressApplication,
  identity: Awaited<ReturnType<typeof seedIdentity>>,
) {
  const response = await request(app.getHttpServer() as App)
    .post('/auth/login')
    .send({ email: identity.user.email, password: identity.password })
    .expect(201);
  const body = response.body as { data: { access_token: string } };
  expect(body.data.access_token).toEqual(expect.any(String));
  expect(body.data.access_token.length).toBeGreaterThan(20);
  return body.data.access_token;
}
