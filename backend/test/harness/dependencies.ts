import { DataSource } from 'typeorm';
import Redis from 'ioredis';

export function fixtureUrl(name: 'TEST_DATABASE_URL' | 'TEST_REDIS_URL'): URL {
  const value = process.env[name];
  if (!value)
    throw new Error(
      `${name} is required; required tests cannot pass without isolated infrastructure.`,
    );
  const url = new URL(value);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    throw new Error(`${name} must target a loopback isolated fixture.`);
  }
  if (
    name === 'TEST_DATABASE_URL' &&
    (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      !url.pathname.startsWith('/zenith_test_'))
  ) {
    throw new Error(
      'TEST_DATABASE_URL must name a disposable zenith_test_ PostgreSQL database.',
    );
  }
  if (name === 'TEST_REDIS_URL' && url.protocol !== 'redis:')
    throw new Error('TEST_REDIS_URL must use the isolated Redis fixture.');
  return url;
}

export async function requirePostgres(schema = true): Promise<void> {
  const url = fixtureUrl('TEST_DATABASE_URL');
  const db = new DataSource({
    type: 'postgres',
    url: url.href,
    synchronize: false,
    extra: { connectionTimeoutMillis: 2000 },
  });
  try {
    await db.initialize();
    const rows: Array<{ version: string; vector: string | null }> =
      await db.query(
        "SELECT current_setting('server_version') AS version, (SELECT default_version FROM pg_available_extensions WHERE name = 'vector') AS vector",
      );
    if (!rows[0]?.version.startsWith('17.') || !rows[0]?.vector)
      throw new Error('PostgreSQL 17 with pgvector is required.');
    if (schema) {
      const tables: Array<{
        projects: string | null;
        migrations: string | null;
      }> = await db.query(
        "SELECT to_regclass('public.projects')::text AS projects, to_regclass('public.migrations')::text AS migrations",
      );
      if (!tables[0]?.projects || !tables[0]?.migrations)
        throw new Error(
          'Official migrated schema is required (P0-E1); no synchronize or substitute schema is permitted.',
        );
    }
  } catch (error) {
    throw new Error(
      `Isolated PostgreSQL fixture/setup unavailable: ${error instanceof Error ? error.message : 'unknown failure'}`,
    );
  } finally {
    if (db.isInitialized) await db.destroy();
  }
}

export async function requireRedis(): Promise<void> {
  const url = fixtureUrl('TEST_REDIS_URL');
  const redis = new Redis(url.href, {
    lazyConnect: true,
    connectTimeout: 2000,
    retryStrategy: () => null,
    maxRetriesPerRequest: 0,
  });
  redis.on('error', () => undefined); // Connection failures are propagated below.
  try {
    await redis.connect();
    if ((await redis.ping()) !== 'PONG')
      throw new Error('Redis did not acknowledge PING.');
  } catch {
    throw new Error(
      'Isolated Redis fixture/setup unavailable; required tests cannot pass without Redis.',
    );
  } finally {
    // ioredis schedules a disconnect timeout even for an already closed stream.
    if (redis.status !== 'end') redis.disconnect();
  }
}
