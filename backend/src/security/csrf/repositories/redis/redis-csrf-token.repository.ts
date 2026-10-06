import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SECURITY_STORE_TOKEN } from '../../../../cache/constants/cache.tokens';
import { ISecurityStore } from '../../../../cache/interfaces/cache.interfaces';
import { ICsrfTokenRepository } from '../../interfaces/csrf.interfaces';

/**
 * Owns the `csrf:<userId>` key schema. Only this class is permitted to
 * construct CSRF cache keys; command/query services depend on this port,
 * never on the cache store directly. This makes the storage substrate
 * swappable (e.g., migration to a tamper-evident JWT envelope) by
 * replacing this single class.
 */
@Injectable()
export class RedisCsrfTokenRepository extends ICsrfTokenRepository {
  constructor(
    @Inject(SECURITY_STORE_TOKEN) private readonly cacheStore: ISecurityStore,
  ) {
    super();
  }

  async get(userId: string): Promise<string | null> {
    const token = await this.cacheStore.get<unknown>(this.key(userId));
    if (
      token !== null &&
      (typeof token !== 'string' || !token || token.length > 512)
    ) {
      throw new ServiceUnavailableException('CSRF state unavailable');
    }
    return token;
  }

  async set(userId: string, token: string, ttlSeconds: number): Promise<void> {
    if (
      !(await this.cacheStore.set(this.key(userId), token, { ttl: ttlSeconds }))
    ) {
      throw new ServiceUnavailableException('CSRF state unavailable');
    }
  }

  async delete(userId: string): Promise<void> {
    await this.cacheStore.del(this.key(userId));
  }

  private key(userId: string): string {
    return `csrf:${userId}`;
  }
}
