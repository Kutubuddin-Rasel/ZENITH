import { ConfigService } from '@nestjs/config';
import * as dotenv from 'dotenv';
import { join } from 'path';
import { createDatabaseDataSource } from './database.config';

// CLI-only environment loading; importing the runtime factory has no side effects.
// A3 certification copies exclude .env and supply only owned fixture settings.
dotenv.config({ path: join(__dirname, '../../../.env') });
const config = new ConfigService();
for (const key of [
  'DATABASE_HOST',
  'DATABASE_PORT',
  'DATABASE_USER',
  'DATABASE_PASS',
  'DATABASE_NAME',
]) {
  const value = config.get<unknown>(key);
  if (typeof value !== 'string' || value.length === 0)
    throw new Error(`[Database] ${key} is required for the migration CLI.`);
}

export const AppDataSource = createDatabaseDataSource(config);
