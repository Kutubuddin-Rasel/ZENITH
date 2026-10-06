import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import Redis from 'ioredis';
import { CACHE_CLIENT_TOKEN } from '../constants/cache.tokens';
import { CacheOptions, ISecurityStore } from '../interfaces/cache.interfaces';
import { buildCacheKey } from '../utils/cache-key.util';

/** Authoritative security state: only a successful Redis miss returns null. */
@Injectable()
export class RedisSecurityStore implements ISecurityStore {
  constructor(@Inject(CACHE_CLIENT_TOKEN) private readonly client: Redis) {}

  private async execute<T>(operation: () => Promise<T>): Promise<T> {
    if (this.client.status !== 'ready')
      throw new ServiceUnavailableException('Security state unavailable');
    try {
      return await operation();
    } catch {
      throw new ServiceUnavailableException('Security state unavailable');
    }
  }

  get<T>(key: string, options?: CacheOptions): Promise<T | null> {
    return this.execute(async () => {
      const value = await this.client.get(buildCacheKey(key, options));
      if (value === null) return null;
      const decoded: unknown = JSON.parse(value);
      if (decoded === null) throw new Error('Invalid security state');
      return decoded as T;
    });
  }

  set<T>(key: string, value: T, options: CacheOptions): Promise<boolean> {
    return this.execute(async () => {
      if (!Number.isSafeInteger(options.ttl) || options.ttl! <= 0)
        throw new Error('Invalid security TTL');
      const result = await this.client.set(
        buildCacheKey(key, options),
        JSON.stringify(value),
        'EX',
        options.ttl!,
      );
      if (result !== 'OK') throw new Error('Security write failed');
      return true;
    });
  }

  del(key: string, options?: CacheOptions): Promise<void> {
    return this.execute(async () => {
      await this.client.del(buildCacheKey(key, options));
    });
  }

  incr(key: string, options: CacheOptions): Promise<number> {
    return this.execute(async () => {
      if (!Number.isSafeInteger(options.ttl) || options.ttl! <= 0)
        throw new Error('Invalid security TTL');
      const result = await this.client.eval(
        "local v = redis.call('GET', KEYS[1]); if v and (not tonumber(v) or tonumber(v) < 1 or redis.call('PTTL', KEYS[1]) < 0) then return redis.error_reply('Invalid security counter'); end; local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return n",
        1,
        buildCacheKey(key, options),
        options.ttl!,
      );
      if (
        typeof result !== 'number' ||
        !Number.isSafeInteger(result) ||
        result < 1
      )
        throw new Error('Security counter failed');
      return result;
    });
  }
}
