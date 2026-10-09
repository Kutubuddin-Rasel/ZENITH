import { ConfigService } from '@nestjs/config';
import { DataSource, DataSourceOptions } from 'typeorm';
import type { Pool } from 'pg';
import { createDatabaseConfig } from './database.config';

class MetadataDataSource extends DataSource {
  inspectMetadata(): Promise<void> {
    return this.buildMetadatas();
  }
}

function config(values: Record<string, unknown> = {}): ConfigService {
  const service = new ConfigService({
    NODE_ENV: 'test',
    DATABASE_HOST: '127.0.0.1',
    DATABASE_PORT: '1',
    DATABASE_USER: 'synthetic',
    DATABASE_PASS: 'synthetic',
    DATABASE_RUNTIME_USER: 'synthetic-runtime',
    DATABASE_RUNTIME_PASS: 'synthetic-runtime-password',
    DATABASE_NAME: 'zenith_test_e1',
    ...values,
  });
  return service;
}

describe('Database lifecycle configuration', () => {
  it.each(['DATABASE_RUNTIME_USER', 'DATABASE_RUNTIME_PASS'])(
    'requires explicit %s without using migration credentials',
    (key) => {
      const previous = process.env[key];
      delete process.env[key];
      try {
        for (const value of [undefined, '', ' \t '])
          expect(() => createDatabaseConfig(config({ [key]: value }))).toThrow(
            key,
          );
      } finally {
        if (previous !== undefined) process.env[key] = previous;
      }
    },
  );

  it('separates runtime credentials from the official migration target', () => {
    const runtime = createDatabaseConfig(config());
    const migration = createDatabaseConfig(config(), 'migration');
    if (runtime.type !== 'postgres' || migration.type !== 'postgres')
      throw new Error('Expected PostgreSQL');
    expect(runtime.username).toBe('synthetic-runtime');
    expect(runtime.password).toBe('synthetic-runtime-password');
    expect(migration.username).toBe('synthetic');
    expect(migration.password).toBe('synthetic');
  });
  it.each(['test', 'development', 'production'])(
    'never synchronizes or applies migrations on %s startup',
    (environment) => {
      const options = createDatabaseConfig(
        config({ NODE_ENV: environment, DATABASE_SSL_ENABLED: 'false' }),
      );
      expect(options.synchronize).toBe(false);
      expect(options.migrationsRun).toBe(false);
      expect(options.dropSchema).toBe(false);
      expect(options.migrationsTransactionMode).toBe('all');
      if (options.type !== 'postgres') throw new Error('Expected PostgreSQL');
      expect(options.installExtensions).toBe(false);
    },
  );

  it.each([undefined, 'true', 'false', true, false])(
    'parses database boolean %s explicitly',
    (value) => {
      const options = createDatabaseConfig(
        config({ DATABASE_LOGGING: value, DATABASE_QUERY_LOG: value }),
      );
      expect(options.logging).toBe(value === true || value === 'true');
      const log = jest.spyOn(console, 'log').mockImplementation(() => {});
      try {
        const pool = options.extra as { log: (message: string) => void };
        pool.log('synthetic checkpoint');
        expect(log).toHaveBeenCalledTimes(
          value === true || value === 'true' ? 1 : 0,
        );
      } finally {
        log.mockRestore();
      }
    },
  );

  it.each(['1', '0', 'yes', '', 'synthetic-secret-canary'])(
    'rejects malformed boolean without echoing it: %s',
    (value) => {
      expect(() =>
        createDatabaseConfig(config({ DATABASE_LOGGING: value })),
      ).toThrow('DATABASE_LOGGING must be true or false');
      expect(() =>
        createDatabaseConfig(config({ DATABASE_LOGGING: value })),
      ).not.toThrow(value || 'canary');
    },
  );

  it.each([
    'DB_SYNCHRONIZE',
    'DATABASE_SYNCHRONIZE',
    'DATABASE_MIGRATIONS_RUN',
  ])('refuses schema mutation flag %s', (key) => {
    expect(() => createDatabaseConfig(config({ [key]: 'true' }))).toThrow(
      `${key} cannot be enabled`,
    );
    expect(createDatabaseConfig(config({ [key]: 'false' })).synchronize).toBe(
      false,
    );
  });

  it('does not enable SSL for the string false', () => {
    const options = createDatabaseConfig(
      config({ DATABASE_SSL_ENABLED: 'false' }),
    );
    if (options.type !== 'postgres') throw new Error('Expected PostgreSQL');
    expect(options.ssl).toBe(false);
  });

  it('preserves strict production TLS when explicitly enabled', () => {
    const options = createDatabaseConfig(
      config({
        NODE_ENV: 'production',
        DATABASE_SSL_ENABLED: 'true',
        DATABASE_SSL_CA: Buffer.from('synthetic-ca').toString('base64'),
      }),
    );
    if (options.type !== 'postgres') throw new Error('Expected PostgreSQL');
    expect(options.ssl).toEqual({
      rejectUnauthorized: true,
      ca: Buffer.from('synthetic-ca'),
    });
  });

  it('parses string numbers without changing pool defaults', () => {
    const options = createDatabaseConfig(config({ DATABASE_PORT: '5433' }));
    if (options.type !== 'postgres') throw new Error('Expected PostgreSQL');
    expect(options.port).toBe(5433);
    expect(options.extra).toMatchObject({ max: 20, min: 5 });
  });

  it.each(['not-a-port', '-1', '65536', '1.5'])(
    'rejects invalid port %s',
    (value) => {
      expect(() =>
        createDatabaseConfig(config({ DATABASE_PORT: value })),
      ).toThrow('DATABASE_PORT must be an integer');
    },
  );

  it('discovers valid complete application metadata without connecting', async () => {
    const options = createDatabaseConfig(config()) as DataSourceOptions;
    const source = new MetadataDataSource(options);
    await source.inspectMetadata();
    expect(source.isInitialized).toBe(false);
    expect(
      source.entityMetadatas.filter((m) => m.tableType !== 'junction'),
    ).toHaveLength(83);
    expect(new Set(source.entityMetadatas.map((m) => m.tablePath)).size).toBe(
      83,
    );
    expect(source.migrations.map((migration) => migration.name).sort()).toEqual(
      [
        'PreDeploymentBaseline1791072000000',
        'TenantRowLevelSecurity1791504000000',
      ],
    );
    expect(new Set(source.migrations.map((m) => m.name)).size).toBe(2);
    expect(
      source.getMetadata('Invite').findColumnWithPropertyName('inviteeEmail')
        ?.type,
    ).toBe('varchar');
    expect(
      source.entityMetadatas
        .filter((m) => m.tablePath === 'user_security_settings')
        .map((m) => m.name)
        .sort(),
    ).toEqual(['NotificationPreference', 'SessionPolicy']);
  });
});

describe('Migration CLI effective target', () => {
  const originalEnvironment = process.env;
  const explicit = {
    host: '127.0.0.1',
    port: 5433,
    user: 'synthetic',
    password: 'synthetic-migration-password',
    database: 'zenith_test_migration',
  };
  const required = [
    'DATABASE_HOST',
    'DATABASE_PORT',
    'DATABASE_USER',
    'DATABASE_PASS',
    'DATABASE_NAME',
  ];

  beforeEach(() => {
    process.env = {
      NODE_ENV: 'production',
      DATABASE_SSL_ENABLED: 'false',
      DATABASE_HOST: explicit.host,
      DATABASE_PORT: String(explicit.port),
      DATABASE_USER: explicit.user,
      DATABASE_PASS: explicit.password,
      DATABASE_NAME: explicit.database,
    };
    // Fixture inputs only: never load an owner's .env during a unit test.
    jest.doMock('dotenv', () => ({ config: () => ({ parsed: {} }) }));
  });

  afterEach(() => {
    process.env = originalEnvironment;
    jest.dontMock('dotenv');
  });

  async function effectiveTarget() {
    const targets: Array<typeof explicit> = [];
    await jest.isolateModulesAsync(async () => {
      const { AppDataSource } = await import('./migration-data-source');
      if (AppDataSource.options.type !== 'postgres') {
        throw new Error('Expected PostgreSQL migration target');
      }
      const { Pool, Client } = await import('pg');
      const pools: Pool[] = [];
      const offline = new Error('Offline connection boundary');
      const connect = jest
        .spyOn(Pool.prototype, 'connect')
        .mockImplementation(function (this: Pool) {
          pools.push(this);
          // Real TypeORM pool options and installed pg resolution, no socket.
          const client = new Client(this.options);
          targets.push({
            host: client.host,
            port: client.port,
            user: client.user ?? '',
            password: client.password ?? '',
            database: client.database ?? '',
          });
          throw offline;
        });
      try {
        await expect(AppDataSource.initialize()).rejects.toBe(offline);
        expect(AppDataSource.isInitialized).toBe(false);
        expect(AppDataSource.options.replication).toBeUndefined();
        expect(targets).toHaveLength(1);
      } finally {
        connect.mockRestore();
        await Promise.all(pools.map((pool) => pool.end()));
      }
    });
    return targets[0];
  }

  function blankReplication(value = '') {
    for (const endpoint of ['MASTER', 'SLAVE']) {
      for (const field of ['HOST', 'USER', 'PASS', 'NAME']) {
        process.env[`DATABASE_${endpoint}_${field}`] = value;
      }
    }
  }

  async function loadEntry() {
    await jest.isolateModulesAsync(async () => {
      await import('./migration-data-source');
    });
  }

  it('constructs one pool using the complete explicit target', async () => {
    expect(await effectiveTarget()).toEqual(explicit);
  });

  it('ignores blank replication and ambient PostgreSQL targets', async () => {
    blankReplication();
    const ambient = {
      PGHOST: 'ambient-host.invalid',
      PGPORT: '65432',
      PGUSER: 'ambient-user',
      PGPASSWORD: 'ambient-password',
      PGDATABASE: 'ambient_database',
    };
    Object.assign(process.env, ambient);
    expect(await effectiveTarget()).toEqual(explicit);
    for (const [key, value] of Object.entries(ambient)) {
      expect(process.env[key]).toBe(value);
    }
  });

  it('does not fall back to pg defaults when replicas are blank', async () => {
    blankReplication();
    expect(await effectiveTarget()).toEqual(explicit);
  });

  it('ignores divergent production primary and replica targets', async () => {
    for (const endpoint of ['MASTER', 'SLAVE']) {
      Object.assign(process.env, {
        [`DATABASE_${endpoint}_HOST`]: `${endpoint.toLowerCase()}.invalid`,
        [`DATABASE_${endpoint}_PORT`]: '65431',
        [`DATABASE_${endpoint}_USER`]: 'other-user',
        [`DATABASE_${endpoint}_PASS`]: 'other-password',
        [`DATABASE_${endpoint}_NAME`]: 'other_database',
      });
    }
    expect(await effectiveTarget()).toEqual(explicit);
  });

  it('cannot redirect through whitespace replication values', async () => {
    blankReplication(' \t ');
    expect(await effectiveTarget()).toEqual(explicit);
  });

  it.each(required)(
    'rejects missing explicit %s before connection',
    async (key) => {
      delete process.env[key];
      process.env.PGHOST = 'ambient-host.invalid';
      process.env.PGDATABASE = 'ambient_database';
      await expect(loadEntry()).rejects.toThrow(key);
    },
  );

  it.each(required)('rejects whitespace-only explicit %s', async (key) => {
    process.env[key] = ' \t ';
    await expect(loadEntry()).rejects.toThrow(key);
  });

  it('does not echo malformed secrets or connection URLs', async () => {
    const malformed = 'postgresql://synthetic:secret-canary@invalid/db';
    process.env.DATABASE_PORT = malformed;
    await expect(loadEntry()).rejects.toThrow('DATABASE_PORT');
    await expect(loadEntry()).rejects.not.toThrow(malformed);
    await expect(loadEntry()).rejects.not.toThrow(explicit.password);
  });
});
