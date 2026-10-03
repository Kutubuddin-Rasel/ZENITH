import { ConfigService } from '@nestjs/config';
import { DataSource, DataSourceOptions } from 'typeorm';
import { createDatabaseConfig } from './database.config';

class MetadataDataSource extends DataSource {
  inspectMetadata(): Promise<void> {
    return this.buildMetadatas();
  }
}

function config(values: Record<string, unknown> = {}): ConfigService {
  return new ConfigService({
    NODE_ENV: 'test',
    DATABASE_HOST: '127.0.0.1',
    DATABASE_PORT: '1',
    DATABASE_USER: 'synthetic',
    DATABASE_PASS: 'synthetic',
    DATABASE_NAME: 'zenith_test_e1',
    ...values,
  });
}

describe('Database lifecycle configuration', () => {
  it.each(['test', 'development', 'production'])(
    'never synchronizes or applies migrations on %s startup',
    (environment) => {
      const options = createDatabaseConfig(
        config({ NODE_ENV: environment, DATABASE_SSL_ENABLED: 'false' }),
      );
      expect(options.synchronize).toBe(false);
      expect(options.migrationsRun).toBe(false);
      expect(options.dropSchema).toBe(false);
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
    expect(source.migrations).toHaveLength(14);
    expect(new Set(source.migrations.map((m) => m.name)).size).toBe(14);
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
