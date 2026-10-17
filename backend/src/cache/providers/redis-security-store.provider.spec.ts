import Redis from 'ioredis';
import { RedisSecurityStore } from './redis-security-store.provider';
import { TokenBlacklistService } from '../../auth/services/token-blacklist.service';

describe('Authoritative security store outcomes', () => {
  const client = {
    status: 'ready',
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
    eval: jest.fn(),
  };
  const store = new RedisSecurityStore(client as unknown as Redis);
  const blacklist = new TokenBlacklistService(store);
  beforeEach(() => {
    jest.resetAllMocks();
    client.status = 'ready';
  });
  it('returns null only for a successful absent read', async () => {
    client.get.mockResolvedValue(null);
    expect(await store.get('missing')).toBeNull();
    expect(await blacklist.isBlacklisted('absent')).toBe(false);
  });
  it('rejects present revocation', async () => {
    client.get.mockResolvedValue('"1"');
    expect(await blacklist.isBlacklisted('revoked')).toBe(true);
  });
  it.each(['end', 'reconnecting', 'connecting'])(
    'throws instead of a miss while %s',
    async (status) => {
      client.status = status;
      await expect(store.get('key')).rejects.toThrow(
        'Security state unavailable',
      );
      expect(client.get).not.toHaveBeenCalled();
    },
  );
  it.each(['read', 'write', 'delete', 'increment'])(
    'propagates sanitized %s failure',
    async (action) => {
      const error = new Error('synthetic-private-provider-canary');
      client.get.mockRejectedValue(error);
      client.set.mockRejectedValue(error);
      client.del.mockRejectedValue(error);
      client.eval.mockRejectedValue(error);
      const call =
        action === 'read'
          ? store.get('key')
          : action === 'write'
            ? store.set('key', '1', { ttl: 60 })
            : action === 'delete'
              ? store.del('key')
              : store.incr('key', { ttl: 60 });
      await expect(call).rejects.toThrow('Security state unavailable');
    },
  );
  it('does not claim a false SET reply was durable revocation', async () => {
    client.set.mockResolvedValue(false);
    await expect(
      blacklist.blacklistToken('jti', Math.floor(Date.now() / 1000) + 60),
    ).rejects.toThrow();
  });
  it('only reports successful writes after OK and preserves TTL/namespace', async () => {
    client.set.mockResolvedValue('OK');
    expect(
      await blacklist.blacklistToken('jti', Math.floor(Date.now() / 1000) + 60),
    ).toBe(true);
    expect(client.set).toHaveBeenCalledWith(
      'token_blacklist:blacklist:jti',
      '"1"',
      'EX',
      60,
    );
  });
  it('treats successful DEL zero as an idempotent clear', async () => {
    client.del.mockResolvedValue(0);
    await expect(store.del('missing')).resolves.toBeUndefined();
  });
  it('rejects corrupt security state instead of admitting it as absent', async () => {
    client.get.mockResolvedValue('not-json');
    await expect(store.get('key')).rejects.toThrow();
  });
  it('rejects a present JSON null instead of treating it as a missing security key', async () => {
    client.get.mockResolvedValue('null');
    await expect(blacklist.isBlacklisted('present-null')).rejects.toThrow(
      'Security state unavailable',
    );
  });
  it('returns explicit unavailable statistics instead of a sentinel', () => {
    expect(() => blacklist.getStats()).toThrow(
      'Blacklist statistics unavailable',
    );
  });

  it('atomically consumes an expiring receipt in its actual namespace', async () => {
    client.eval.mockResolvedValue('{"operation":"oauth"}');
    expect(await store.consume('nonce', { namespace: 'callback' })).toEqual({
      operation: 'oauth',
    });
    expect(client.eval).toHaveBeenCalledWith(
      expect.stringContaining("redis.call('DEL', KEYS[1])"),
      1,
      'callback:nonce',
    );
    expect(client.get).not.toHaveBeenCalled();
    expect(client.del).not.toHaveBeenCalled();
  });

  it('returns an absent receipt only after an acknowledged atomic miss', async () => {
    client.eval.mockResolvedValue(null);
    expect(await store.consume('absent')).toBeNull();
  });

  it.each([false, 0, 'null', 'not-json'])(
    'rejects an ambiguous or corrupt consumption reply %s',
    async (reply) => {
      client.eval.mockResolvedValue(reply);
      await expect(store.consume('nonce')).rejects.toThrow(
        'Security state unavailable',
      );
    },
  );

  it('refuses consumption while disconnected and propagates lost replies', async () => {
    client.status = 'end';
    await expect(store.consume('nonce')).rejects.toThrow(
      'Security state unavailable',
    );
    expect(client.eval).not.toHaveBeenCalled();
    client.status = 'ready';
    client.eval.mockRejectedValue(new Error('synthetic-private-reply'));
    await expect(store.consume('nonce')).rejects.toThrow(
      'Security state unavailable',
    );
  });
});
