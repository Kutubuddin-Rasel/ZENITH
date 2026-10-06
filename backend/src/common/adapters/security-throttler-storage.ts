import { ServiceUnavailableException } from '@nestjs/common';
import { RedisOptions } from 'ioredis';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';

/** Retains the installed atomic limiter and its key/window policy; no local allowance. */
export class SecurityThrottlerStorage extends ThrottlerStorageRedisService {
  constructor(options: RedisOptions) {
    super(options);
    this.scriptSrc =
      `local hits = redis.call('GET', KEYS[1]);
      if hits and (not tonumber(hits) or tonumber(hits) < 1 or redis.call('PTTL', KEYS[1]) < 0) then return redis.error_reply('Invalid rate counter'); end;
      local block = redis.call('GET', KEYS[2]);
      if block and (block ~= '1' or redis.call('PTTL', KEYS[2]) < 0) then return redis.error_reply('Invalid rate block'); end;
      ` + this.scriptSrc;
  }

  async onModuleInit(): Promise<void> {
    if (this.redis.status === 'wait') await this.redis.connect();
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    name: string,
  ) {
    try {
      if (
        this.redis.status !== 'ready' ||
        ![ttl, limit, blockDuration].every(
          (n) => Number.isSafeInteger(n) && n > 0,
        )
      ) {
        throw new Error('Invalid rate state');
      }
      const result: unknown = await this.redis.eval(
        this.scriptSrc,
        2,
        `{${key}:${name}}:hits`,
        `{${key}:${name}}:blocked`,
        name,
        ttl,
        limit,
        blockDuration,
      );
      if (!Array.isArray(result) || result.length !== 4)
        throw new Error('Invalid rate state');
      const values: unknown[] = result;
      if (
        !values.every(
          (n): n is number => typeof n === 'number' && Number.isSafeInteger(n),
        ) ||
        values[0] < 1 ||
        values[1] < 0 ||
        ![0, 1].includes(values[2]) ||
        values[3] < 0
      ) {
        throw new Error('Invalid rate state');
      }
      return {
        totalHits: values[0],
        timeToExpire: Math.ceil(values[1] / 1000),
        isBlocked: values[2] === 1,
        timeToBlockExpire: Math.ceil(values[3] / 1000),
      };
    } catch {
      throw new ServiceUnavailableException('Rate state unavailable');
    }
  }
}
