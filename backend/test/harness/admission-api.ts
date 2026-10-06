import { createHash } from 'crypto';
import { createServer } from 'http';
import { AddressInfo } from 'net';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { ThrottlerStorage } from '@nestjs/throttler';
import { createApplication } from './application';
import { CACHE_CLIENT_TOKEN } from '../../src/cache/constants/cache.tokens';
import { SecurityThrottlerStorage } from '../../src/common/adapters/security-throttler-storage';

async function main() {
  const app = await createApplication();
  const cache = app.get<Redis>(CACHE_CLIENT_TOKEN);
  const meter = app.get<SecurityThrottlerStorage>(ThrottlerStorage).redis;
  const db = app.get(DataSource);
  const direct = app.getHttpServer();
  const trusted = createServer(app.getHttpAdapter().getInstance());
  try {
    await app.listen(0, '::1');
    await new Promise<void>((resolve, reject) => {
      trusted.once('error', reject);
      trusted.listen(0, '127.0.0.1', resolve);
    });
  } catch (error) {
    await app.close();
    throw error;
  }
  const address = direct.address() as AddressInfo;
  const trustedAddress = trusted.address() as AddressInfo;
  const config = Object.fromEntries(
    [
      'TEST_DATABASE_URL',
      'TEST_REDIS_URL',
      'JWT_SECRET',
      'JWT_REFRESH_SECRET',
      'FRONTEND_URL',
      'TRUSTED_PROXIES',
      'REDIS_DB',
      'REDIS_KEY_PREFIX',
      'REDIS_COMMAND_TIMEOUT_MS',
    ].map((key) => [key, process.env[key] ?? null]),
  );
  process.send?.({
    event: 'ready',
    pid: process.pid,
    port: address.port,
    trustedPort: trustedAddress.port,
    listeners: [address, trustedAddress],
    configHash: createHash('sha256')
      .update(JSON.stringify(config))
      .digest('hex'),
  });
  let closing = false;
  async function close() {
    if (closing) return;
    closing = true;
    await new Promise<void>((resolve, reject) =>
      trusted.close((error) => (error ? reject(error) : resolve())),
    );
    await app.close();
    process.send?.({
      event: 'closed',
      pid: process.pid,
      listenersClosed: !direct.listening && !trusted.listening,
      pgClosed: !db.isInitialized,
      cacheStatus: cache.status,
      meterStatus: meter.status,
    });
    process.disconnect?.();
  }
  let queue = Promise.resolve();
  process.on('message', (raw: unknown) => {
    if (!raw || typeof raw !== 'object') return;
    const message = raw as {
      id?: number;
      operation?: string;
      target?: string;
      username?: string;
      password?: string;
    };
    queue = queue
      .then(async () => {
        const client = message.target === 'meter' ? meter : cache;
        switch (message.operation) {
          case 'disconnect': {
            const ended = new Promise<void>((resolve) =>
              client.once('end', resolve),
            );
            client.disconnect();
            await ended;
            break;
          }
          case 'recover':
            await client.connect();
            break;
          case 'auth':
            await client.auth(message.username!, message.password!);
            break;
          case 'stop':
            await close();
            return;
          default:
            throw new Error('Unknown fixture operation');
        }
        process.send?.({ id: message.id, status: client.status });
      })
      .catch((error: unknown) => {
        process.send?.({
          id: message.id,
          error:
            error instanceof Error ? error.message : 'Fixture operation failed',
        });
      });
  });
  process.once('SIGTERM', () => {
    void close();
  });
}
void main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'API fixture startup failed',
  );
  process.exitCode = 1;
  process.disconnect?.();
});
