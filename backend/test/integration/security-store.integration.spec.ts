import Redis from 'ioredis';
import { randomUUID } from 'crypto';
import {
  fixtureUrl,
  requirePostgres,
  requireRedis,
} from '../harness/dependencies';
import { RedisSecurityStore } from '../../src/cache/providers/redis-security-store.provider';
import { TokenBlacklistService } from '../../src/auth/services/token-blacklist.service';

describe('Security Redis authority (real isolated Redis and migrated PG17)', () => {
  let client: Redis;
  let admin: Redis;
  let store: RedisSecurityStore;
  let blacklist: TokenBlacklistService;
  const prefix = `b2-${randomUUID()}:`;
  const readOnly = `b2ro${randomUUID().replaceAll('-', '')}`;
  beforeAll(async () => {
    await requirePostgres();
    await requireRedis();
    const url = fixtureUrl('TEST_REDIS_URL').toString();
    admin = new Redis(url, { enableOfflineQueue: false });
    client = new Redis(url, {
      keyPrefix: prefix,
      commandTimeout: 150,
      enableOfflineQueue: false,
    });
    await Promise.all([
      new Promise<void>((resolve) => admin.once('ready', resolve)),
      new Promise<void>((resolve) => client.once('ready', resolve)),
    ]);
    store = new RedisSecurityStore(client);
    blacklist = new TokenBlacklistService(store);
  });
  afterAll(async () => {
    if (admin?.status === 'ready') {
      const keys = await admin.keys(`${prefix}*`);
      if (keys.length) await admin.del(...keys);
      await admin.acl('DELUSER', readOnly);
    }
    if (client?.status === 'ready') await client.quit();
    else client?.disconnect();
    await admin?.quit();
  });
  it('normal absence, successful write, disconnect and recovery preserve durable revocation', async () => {
    expect(await blacklist.isBlacklisted('missing')).toBe(false);
    await client.set('token_blacklist:blacklist:present-null', 'null');
    await expect(blacklist.isBlacklisted('present-null')).rejects.toThrow(
      'Security state unavailable',
    );
    expect(
      await blacklist.blacklistToken(
        'durable',
        Math.floor(Date.now() / 1000) + 120,
      ),
    ).toBe(true);
    expect(await blacklist.isBlacklisted('durable')).toBe(true);
    const ended = new Promise<void>((resolve) => client.once('end', resolve));
    client.disconnect();
    await ended;
    await expect(blacklist.isBlacklisted('missing')).rejects.toThrow(
      'Security state unavailable',
    );
    await expect(
      blacklist.blacklistToken('failed', Math.floor(Date.now() / 1000) + 120),
    ).rejects.toThrow();
    await client.connect();
    expect(await blacklist.isBlacklisted('durable')).toBe(true);
    expect(await blacklist.isBlacklisted('missing')).toBe(false);
    expect(await blacklist.isBlacklisted('failed')).toBe(false);
  });
  it('actual Redis ACL write/read errors cannot become successful revocation or admission', async () => {
    await admin.acl(
      'SETUSER',
      readOnly,
      'on',
      '>synthetic-b2-only',
      '~*',
      '+get',
      '+ping',
      '+select',
      '+info',
      '+client',
    );
    await client.auth(readOnly, 'synthetic-b2-only');
    try {
      expect(await store.get('missing')).toBeNull();
      await expect(
        blacklist.blacklistToken(
          'denied-write',
          Math.floor(Date.now() / 1000) + 120,
        ),
      ).rejects.toThrow('Security state unavailable');
      await admin.acl('SETUSER', readOnly, '-get');
      await expect(blacklist.isBlacklisted('missing')).rejects.toThrow(
        'Security state unavailable',
      );
    } finally {
      await client.auth(
        'default',
        decodeURIComponent(fixtureUrl('TEST_REDIS_URL').password),
      );
    }
    expect(await blacklist.isBlacklisted('denied-write')).toBe(false);
  });
  it('command timeout is unavailable; recovery does not retain a local allow decision', async () => {
    await admin.call('CLIENT', 'PAUSE', '500', 'ALL');
    await expect(blacklist.isBlacklisted('durable')).rejects.toThrow(
      'Security state unavailable',
    );
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(await blacklist.isBlacklisted('durable')).toBe(true);
  });
  it('atomic lock increments preserve a finite TTL and truthful clears', async () => {
    const values = await Promise.all(
      Array.from({ length: 5 }, () =>
        store.incr('lock', { ttl: 60, namespace: 'auth' }),
      ),
    );
    expect(values.sort()).toEqual([1, 2, 3, 4, 5]);
    expect(await store.get('lock', { namespace: 'auth' })).toBe(5);
    expect(await client.ttl('auth:lock')).toBeGreaterThan(0);
    await store.del('lock', { namespace: 'auth' });
    expect(await store.get('lock', { namespace: 'auth' })).toBeNull();
  });
});
