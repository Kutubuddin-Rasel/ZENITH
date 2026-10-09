import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { fixtureUrl } from './dependencies';

const databases = new WeakMap<INestApplication, DataSource>();

/** Synthetic preparation and independent after-state only; never injected into the application. */
export async function setupDatabase(
  app: INestApplication,
): Promise<DataSource> {
  const existing = databases.get(app);
  if (existing) return existing;
  const runtime = fixtureUrl('TEST_DATABASE_URL');
  const setup = new URL(process.env.ZENITH_TEST_FIXTURE_DATABASE_URL || '');
  if (
    runtime.username !== 'zenith_c2_app' ||
    setup.username !== 'zenith_fixture' ||
    setup.hostname !== runtime.hostname ||
    setup.port !== runtime.port ||
    setup.pathname !== runtime.pathname
  )
    throw new Error('Separate owned fixture preparation URL required');
  const options = app.get(DataSource).options;
  if (options.type !== 'postgres')
    throw new Error('PostgreSQL fixture required');
  const db = new DataSource({
    ...options,
    url: undefined,
    host: setup.hostname,
    port: Number(setup.port || '5432'),
    database: setup.pathname.slice(1),
    username: decodeURIComponent(setup.username),
    password: decodeURIComponent(setup.password),
    replication: undefined,
    synchronize: false,
    migrationsRun: false,
    dropSchema: false,
  });
  await db.initialize();
  try {
    const [identity] = await db.query<Array<{ role: string }>>(
      'SELECT current_user role',
    );
    if (identity.role !== 'zenith_fixture')
      throw new Error('Unexpected fixture preparation identity');
    databases.set(app, db);
    return db;
  } catch (error) {
    await db.destroy();
    throw error;
  }
}

export async function closeSetupDatabase(
  app?: INestApplication,
): Promise<void> {
  if (!app) return;
  const db = databases.get(app);
  databases.delete(app);
  if (db?.isInitialized) await db.destroy();
}
