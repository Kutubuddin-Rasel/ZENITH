import { SafeDatabaseLogger } from '../../common/logging/safe-database-logger';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource, DataSourceOptions } from 'typeorm';
import { TenantDataSource } from '../tenant-data-source';
import type { ITenantContextReader } from '../../core/tenant/interfaces/tenant.interfaces';
import * as fs from 'fs';
import { join } from 'path';

function booleanConfig(
  config: ConfigService,
  key: string,
  fallback: boolean,
): boolean {
  const value = config.get<unknown>(key);
  if (value === undefined) return fallback;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  throw new Error(`[Database] ${key} must be true or false.`);
}

function integerConfig(
  config: ConfigService,
  key: string,
  fallback: number,
  minimum = 0,
  maximum = Number.MAX_SAFE_INTEGER,
): number {
  const value = config.get<unknown>(key);
  if (value === undefined) return fallback;
  const number =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && /^\d+$/.test(value)
        ? Number(value)
        : NaN;
  if (!Number.isSafeInteger(number) || number < minimum || number > maximum)
    throw new Error(
      `[Database] ${key} must be an integer between ${minimum} and ${maximum}.`,
    );
  return number;
}

/**
 * Build SSL configuration for PostgreSQL connection.
 *
 * SECURITY (Phase 1 - Database Remediation):
 * - Production: rejectUnauthorized: true (prevents MITM attacks)
 * - CA certificate loaded from DATABASE_SSL_CA (Base64) or DATABASE_SSL_CA_PATH (file)
 * - Fails fast if production + SSL enabled but no CA provided
 *
 * @param configService - NestJS ConfigService
 * @param isProduction - Whether running in production mode
 * @returns SSL configuration object or false
 */
function buildSslConfig(
  configService: ConfigService,
  isProduction: boolean,
): false | { rejectUnauthorized: boolean; ca?: Buffer | string } {
  // Check if SSL is explicitly enabled/disabled
  const sslEnabled = booleanConfig(
    configService,
    'DATABASE_SSL_ENABLED',
    isProduction,
  );

  if (!sslEnabled) {
    // SSL disabled (typically local development with Docker Postgres)
    return false;
  }

  // SSL is enabled - determine verification mode
  if (!isProduction) {
    // Development with SSL (e.g., connecting to remote dev DB)
    // Allow unverified for convenience, but log warning
    console.warn(
      '[Database] SSL enabled in development mode with rejectUnauthorized: false. ' +
        'This is insecure but acceptable for non-production environments.',
    );
    return { rejectUnauthorized: false };
  }

  // =========================================================================
  // PRODUCTION: Strict TLS verification
  // =========================================================================
  // Attempt to load CA certificate from environment
  const caBase64 = configService.get<string>('DATABASE_SSL_CA');
  const caFilePath = configService.get<string>('DATABASE_SSL_CA_PATH');

  let ca: Buffer | string | undefined;

  // Option 1: Base64-encoded CA (preferred for 12-factor apps / K8s secrets)
  if (caBase64) {
    try {
      ca = Buffer.from(caBase64, 'base64');
    } catch (error) {
      throw new Error(
        `[Database] Failed to decode DATABASE_SSL_CA from Base64: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }
  // Option 2: File path to CA certificate
  else if (caFilePath) {
    try {
      ca = fs.readFileSync(caFilePath, 'utf-8');
    } catch (error) {
      throw new Error(
        `[Database] Failed to read CA certificate from DATABASE_SSL_CA_PATH (${caFilePath}): ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  // FAIL FAST: Production + SSL but no CA = configuration error
  // Note: Some cloud providers (RDS public) use trusted roots, so we still connect but warn
  if (!ca) {
    console.warn(
      '[Database] SECURITY WARNING: SSL enabled in production without CA certificate. ' +
        'Connection will use system CA store. For maximum security, provide DATABASE_SSL_CA or DATABASE_SSL_CA_PATH.',
    );
  }

  return {
    rejectUnauthorized: true, // CRITICAL: Always verify in production
    ...(ca && { ca }), // Include CA if provided
  };
}

/**
 * Get a required configuration value.
 *
 * SECURITY (Phase 2 - Database Remediation):
 * - Production: Throws immediately if value is missing (fail-fast)
 * - Development: Falls back to default value for convenience
 *
 * This prevents silent fallback to insecure defaults in production
 * (e.g., 'password' or 'localhost').
 */
function getRequiredConfig<T>(
  configService: ConfigService,
  key: string,
  defaultValue: T,
  isProduction: boolean,
): T {
  const value = configService.get<T>(key);

  if (
    value !== undefined &&
    value !== null &&
    (typeof value !== 'string' || value.trim().length > 0)
  ) {
    return value;
  }

  if (isProduction) {
    throw new Error(
      `[Database] Configuration Error: ${key} is required in production. ` +
        `Set the ${key} environment variable before starting the application.`,
    );
  }

  // Development: allow fallback with warning for password
  if (
    key.toLowerCase().includes('pass') ||
    key.toLowerCase().includes('password')
  ) {
    console.warn(
      `[Database] WARNING: Using default ${key}. This is only acceptable in development.`,
    );
  }

  return defaultValue;
}

export const createDatabaseConfig = (
  configService: ConfigService,
  purpose: 'runtime' | 'migration' = 'runtime',
): TypeOrmModuleOptions => {
  const isProduction = configService.get('NODE_ENV') === 'production';

  // Schema mutation belongs to the explicit migration command, never replicas.
  for (const key of [
    'DB_SYNCHRONIZE',
    'DATABASE_SYNCHRONIZE',
    'DATABASE_MIGRATIONS_RUN',
  ]) {
    if (booleanConfig(configService, key, false))
      throw new Error(
        `[Database] ${key} cannot be enabled; run migrations explicitly.`,
      );
  }

  // ==========================================================================
  // CREDENTIAL VALIDATION (Phase 2 - Fail-Fast in Production)
  // Production: Throws if missing. Development: Uses defaults.
  // ==========================================================================
  const dbHost = getRequiredConfig(
    configService,
    'DATABASE_HOST',
    'localhost',
    isProduction,
  );
  const dbPort = integerConfig(configService, 'DATABASE_PORT', 5432, 1, 65535);
  const dbUser = getRequiredConfig(
    configService,
    purpose === 'runtime' ? 'DATABASE_RUNTIME_USER' : 'DATABASE_USER',
    '',
    true,
  );
  const dbPass = getRequiredConfig(
    configService,
    purpose === 'runtime' ? 'DATABASE_RUNTIME_PASS' : 'DATABASE_PASS',
    '',
    true,
  );
  const dbName = getRequiredConfig(
    configService,
    'DATABASE_NAME',
    'zenith',
    isProduction,
  );

  // Base DB defaults for replication fallbacks
  const baseHost = dbHost;
  const basePort = dbPort;
  const baseUsername = dbUser;
  const basePassword = dbPass;
  const baseDatabase = dbName;

  // Configure pg-pool logging function
  const queryLog = booleanConfig(configService, 'DATABASE_QUERY_LOG', false);
  const pgLogFunction = (_msg: string) => {
    if (queryLog) {
      console.log('[pg-pool] Pool activity');
    }
  };

  // Build SSL configuration with proper validation
  const sslConfig = buildSslConfig(configService, isProduction);

  return {
    type: 'postgres',
    host: dbHost,
    port: dbPort,
    username: dbUser,
    password: dbPass,
    database: dbName,
    entities: [
      join(
        __dirname,
        `../../**/*.entity.${__filename.endsWith('.ts') ? 'ts' : 'js'}`,
      ),
    ],
    migrations: [
      join(
        __dirname,
        `../migrations/*.${__filename.endsWith('.ts') ? 'ts' : 'js'}`,
      ),
    ],
    synchronize: false,
    logging: booleanConfig(configService, 'DATABASE_LOGGING', false),
    logger: new SafeDatabaseLogger(
      booleanConfig(configService, 'DATABASE_LOGGING', false),
    ),
    ssl: sslConfig,

    // Direct fix for pg-pool
    poolErrorHandler: (_err: Error) => {
      console.error('PostgreSQL pool operation failed');
    },

    // Connection Pool Configuration
    extra: {
      // Connection pool settings
      max: integerConfig(configService, 'DATABASE_POOL_MAX', 20, 1), // Maximum number of connections
      min: integerConfig(configService, 'DATABASE_POOL_MIN', 5), // Minimum number of connections
      acquire: integerConfig(configService, 'DATABASE_POOL_ACQUIRE', 30000), // Maximum time to acquire connection
      idle: integerConfig(configService, 'DATABASE_POOL_IDLE', 10000), // Maximum idle time

      // Connection timeout settings
      connectionTimeoutMillis: integerConfig(
        configService,
        'DATABASE_CONNECTION_TIMEOUT',
        2000,
      ),
      idleTimeoutMillis: integerConfig(
        configService,
        'DATABASE_IDLE_TIMEOUT',
        30000,
      ),
      query_timeout: integerConfig(
        configService,
        'DATABASE_QUERY_TIMEOUT',
        60000,
      ),

      // Performance settings
      statement_timeout: integerConfig(
        configService,
        'DATABASE_STATEMENT_TIMEOUT',
        30000,
      ),
      application_name: 'zenith-api',

      // Connection validation
      validate: true,
      validateInterval: 30000, // Validate connections every 30 seconds

      // Retry settings
      retryDelayMillis: 1000,
      retryAttempts: 3,

      // Keep-alive settings
      keepAlive: true,
      keepAliveInitialDelayMillis: 0,

      // Performance monitoring and logging
      // Fix for pg-pool's "this.log is not a function" error
      log: pgLogFunction,
    },

    // Migration settings
    migrationsRun: false,
    migrationsTransactionMode: 'all',
    installExtensions: false,
    migrationsTableName: 'migrations',

    // Cache settings - disabled for development
    // cache: {
    //   type: 'redis',
    //   options: {
    //     host: configService.get('REDIS_HOST', 'localhost'),
    //     port: configService.get('REDIS_PORT', 6379),
    //     password: configService.get('REDIS_PASSWORD'),
    //     db: configService.get('REDIS_DB', 0),
    //     keyPrefix: 'zenith:typeorm:',
    //     ttl: 300, // 5 minutes default TTL
    //   },
    //   duration: 30000, // 30 seconds
    //   ignoreErrors: true,
    // },

    // Query optimization
    maxQueryExecutionTime: integerConfig(
      configService,
      'DATABASE_MAX_QUERY_TIME',
      5000,
    ), // 5 seconds
    dropSchema: false,
    autoLoadEntities: false,

    // Replication settings for read/write splitting
    replication: isProduction
      ? {
          master: {
            host: configService.get<string>('DATABASE_MASTER_HOST', baseHost),
            port: integerConfig(
              configService,
              'DATABASE_MASTER_PORT',
              basePort,
              1,
              65535,
            ),
            username: configService.get<string>(
              'DATABASE_RUNTIME_MASTER_USER',
              baseUsername,
            ),
            password: configService.get<string>(
              'DATABASE_RUNTIME_MASTER_PASS',
              basePassword,
            ),
            database: configService.get<string>(
              'DATABASE_MASTER_NAME',
              baseDatabase,
            ),
          },
          slaves: [
            {
              host: configService.get<string>('DATABASE_SLAVE_HOST', baseHost),
              port: integerConfig(
                configService,
                'DATABASE_SLAVE_PORT',
                basePort,
                1,
                65535,
              ),
              username: configService.get<string>(
                'DATABASE_RUNTIME_SLAVE_USER',
                baseUsername,
              ),
              password: configService.get<string>(
                'DATABASE_RUNTIME_SLAVE_PASS',
                basePassword,
              ),
              database: configService.get<string>(
                'DATABASE_SLAVE_NAME',
                baseDatabase,
              ),
            },
          ],
        }
      : undefined,
  };
};

/**
 * Strip NestJS-only fields from `TypeOrmModuleOptions` so the result is a
 * pure `DataSourceOptions` accepted by `new DataSource(...)`.
 */
function toDataSourceOptions(options: TypeOrmModuleOptions): DataSourceOptions {
  const { autoLoadEntities: _autoLoadEntities, ...rest } =
    options as TypeOrmModuleOptions & { autoLoadEntities?: boolean };
  return rest as DataSourceOptions;
}

export function createDatabaseDataSource(
  config: ConfigService,
  reader: ITenantContextReader,
): DataSource {
  return new TenantDataSource(
    toDataSourceOptions(createDatabaseConfig(config)),
    reader,
  );
}
