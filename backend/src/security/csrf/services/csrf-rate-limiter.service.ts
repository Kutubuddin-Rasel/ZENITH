import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SECURITY_STORE_TOKEN } from '../../../cache/constants/cache.tokens';
import { ISecurityStore } from '../../../cache/interfaces/cache.interfaces';
import { CSRF_CONFIG_TOKEN } from '../constants/csrf.tokens';
import {
  CsrfFailureRecord,
  ICsrfConfig,
  ICsrfRateLimiter,
} from '../interfaces/csrf.interfaces';

@Injectable()
export class CsrfRateLimiterService extends ICsrfRateLimiter {
  constructor(
    @Inject(SECURITY_STORE_TOKEN) private readonly store: ISecurityStore,
    @Inject(CSRF_CONFIG_TOKEN) private readonly config: ICsrfConfig,
  ) {
    super();
    if (
      ![
        config.failureThreshold,
        config.failureWindowSeconds,
        config.banDurationSeconds,
      ].every((n) => Number.isSafeInteger(n) && n > 0)
    )
      throw new Error('Invalid CSRF abuse configuration');
  }

  async isBanned(clientIp: string): Promise<boolean> {
    const banned = await this.store.get<unknown>(`csrf_ban:${clientIp}`);
    if (banned !== null && banned !== '1')
      throw new ServiceUnavailableException('CSRF state unavailable');
    return banned === '1';
  }

  async recordFailure(clientIp: string): Promise<CsrfFailureRecord> {
    const failureCount = await this.store.incr(`csrf_fail:${clientIp}`, {
      ttl: this.config.failureWindowSeconds,
    });
    if (!Number.isSafeInteger(failureCount) || failureCount < 1)
      throw new ServiceUnavailableException('CSRF state unavailable');
    const banTriggered = failureCount >= this.config.failureThreshold;
    if (
      banTriggered &&
      !(await this.store.set(`csrf_ban:${clientIp}`, '1', {
        ttl: this.config.banDurationSeconds,
      }))
    ) {
      throw new ServiceUnavailableException('CSRF state unavailable');
    }
    return { failureCount, banTriggered };
  }
}
