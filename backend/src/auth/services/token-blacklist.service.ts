import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SECURITY_STORE_TOKEN } from '../../cache/constants/cache.tokens';
import { ISecurityStore } from '../../cache/interfaces/cache.interfaces';

@Injectable()
export class TokenBlacklistService {
  constructor(
    @Inject(SECURITY_STORE_TOKEN) private readonly store: ISecurityStore,
  ) {}

  async blacklistToken(jti: string, expiresAt: number): Promise<boolean> {
    const ttl = expiresAt - Math.floor(Date.now() / 1000);
    // Already expired credentials cannot be admitted; no write is needed.
    if (ttl <= 0) return true;
    if (!jti || !Number.isSafeInteger(ttl))
      throw new ServiceUnavailableException(
        'Security invalidation unavailable',
      );
    const written = await this.store.set(`blacklist:${jti}`, '1', {
      ttl,
      namespace: 'token_blacklist',
    });
    if (!written)
      throw new ServiceUnavailableException(
        'Security invalidation unavailable',
      );
    return true;
  }

  async isBlacklisted(jti: string): Promise<boolean> {
    if (!jti) return true;
    return (
      (await this.store.get(`blacklist:${jti}`, {
        namespace: 'token_blacklist',
      })) !== null
    );
  }

  async blacklistMultiple(
    tokens: Array<{ jti: string; expiresAt: number }>,
  ): Promise<number> {
    await Promise.all(
      tokens.map((token) => this.blacklistToken(token.jti, token.expiresAt)),
    );
    return tokens.length;
  }

  getStats(): Promise<{ activeBlacklistEntries: number }> {
    throw new ServiceUnavailableException('Blacklist statistics unavailable');
  }
}
