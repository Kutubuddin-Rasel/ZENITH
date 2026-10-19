import {
  FILE_CONTENT_POLICY,
  type FileContentPolicy,
  FILE_SCANNER_SETTINGS,
} from '../../src/attachments';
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
import { ClsService } from 'nestjs-cls';
import { TenantContext } from '../../src/core/tenant/tenant-context.service';
import { TenantDataSource } from '../../src/database/tenant-data-source';
import { AuthUserRepository } from '../../src/auth/repositories/abstract/auth-user.repository.abstract';
import { OnboardingService } from '../../src/onboarding/services/onboarding.service';

/** Trusted fixture setup only; transport assertions still use the actual global guards. */
export async function withTenantScope<T>(
  app: NestExpressApplication,
  identity: User,
  work: () => Promise<T>,
): Promise<T> {
  const persisted = await app.get(AuthUserRepository).findById(identity.id);
  if (
    !persisted?.organizationId ||
    persisted.organizationId !== identity.organizationId
  )
    throw new Error('Fixture identity has no matching persisted tenant');
  return app.get(ClsService).runWith({}, async () => {
    const context = app.get(TenantContext);
    context.setTenantId(persisted.organizationId!);
    context.setActorId(persisted.id);
    try {
      return await work();
    } finally {
      context.closeScope();
    }
  });
}

/** Setup connection changes only fixture ACLs; application queries keep the non-owner role. */
export async function denyFixtureSelect<T>(
  table: 'ip_access_rules' | 'api_keys',
  work: () => Promise<T>,
): Promise<T> {
  const application = fixtureUrl('TEST_DATABASE_URL');
  const setup = new URL(process.env.ZENITH_TEST_SETUP_DATABASE_URL || '');
  if (
    application.username !== 'zenith_c2_app' ||
    setup.username !== 'zenith_c2_owner' ||
    setup.hostname !== application.hostname ||
    setup.port !== application.port ||
    setup.pathname !== application.pathname ||
    !['ip_access_rules', 'api_keys'].includes(table)
  )
    throw new Error(
      'Separate owner setup and non-owner application fixture required',
    );
  const db = new DataSource({
    type: 'postgres',
    url: setup.href,
    synchronize: false,
  });
  await db.initialize();
  try {
    await db.query(`REVOKE SELECT ON "${table}" FROM zenith_c2_app`);
    try {
      return await work();
    } finally {
      await db.query(`GRANT SELECT ON "${table}" TO zenith_c2_app`);
    }
  } finally {
    await db.destroy();
  }
}

export async function createApplication(
  features: {
    webSockets?: boolean;
    fileContentPolicy?: FileContentPolicy;
    fileScanner?: { host: string; port: number; enabled: boolean };
  } = {},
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
    DATABASE_RUNTIME_USER: decodeURIComponent(database.username),
    DATABASE_RUNTIME_PASS: decodeURIComponent(database.password),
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
  let db: TenantDataSource | undefined;
  let app: NestExpressApplication | undefined;
  let adapter: RedisIoAdapter | undefined;
  try {
    const builder = Test.createTestingModule({ imports: [AppModule] })
      // Actual PostgreSQL DataSource, not a fake repository or security control.
      // Runtime test default synchronize is forbidden; schema is migration-owned.
      .overrideProvider(DataSource)
      .useFactory({
        inject: [ClsService],
        factory: async (cls: ClsService) => {
          db = new TenantDataSource(
            {
              ...options,
              entities: [join(__dirname, '../../src/**/*.entity.ts')],
              synchronize: false,
              migrationsRun: false,
              dropSchema: false,
            } as DataSourceOptions,
            new TenantContext(cls),
          );
          return db.initialize();
        },
      });
    if (features.fileContentPolicy)
      builder
        .overrideProvider(FILE_CONTENT_POLICY)
        .useValue(features.fileContentPolicy);
    if (features.fileScanner)
      builder
        .overrideProvider(FILE_SCANNER_SETTINGS)
        .useValue(features.fileScanner);
    const module = await builder.compile();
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
      if (db?.isInitialized) await db.destroy();
    }
    throw error;
  }
}

export async function seedIdentity(
  app: NestExpressApplication,
  isSuperAdmin = false,
) {
  const password = 'Synthetic-A3-only-password-42!';
  const user = await app.get(AuthUserRepository).provisionRegistration(
    {
      email: `a3-${randomUUID()}@example.invalid`,
      name: 'Synthetic A3',
      passwordHash: await app.get(PasswordService).hash(password),
      isSuperAdmin,
      isActive: true,
      emailVerified: true,
      passwordVersion: 3,
    },
    app.get(OnboardingService).createInitialProgress(),
    `Synthetic A3 ${randomUUID()}`,
  );
  const organization = await withTenantScope(app, user, () =>
    app
      .get(DataSource)
      .getRepository(Organization)
      .findOneByOrFail({ id: user.organizationId }),
  );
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
