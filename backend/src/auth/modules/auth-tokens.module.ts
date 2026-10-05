import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { CacheModule } from '../../cache/cache.module';
import { SessionsModule } from './sessions.module';
import { TokenService } from '../services/tokens/token.service';
import { TokenBlacklistService } from '../services/token-blacklist.service';
import { AccountLockoutService } from '../services/core/account-lockout.service';
import {
  ACCOUNT_LOCKOUT_POLICY_TOKEN,
  TOKEN_ISSUER_TOKEN,
  TOKEN_REVOKER_TOKEN,
  TOKEN_VERIFIER_TOKEN,
} from '../constants/auth.tokens';

/** Leaf capability owner shared by HTTP and WS, without importing the Auth aggregator. */
@Module({
  imports: [
    CacheModule,
    SessionsModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  providers: [
    TokenService,
    TokenBlacklistService,
    AccountLockoutService,
    {
      provide: ACCOUNT_LOCKOUT_POLICY_TOKEN,
      useExisting: AccountLockoutService,
    },
    { provide: TOKEN_ISSUER_TOKEN, useExisting: TokenService },
    { provide: TOKEN_VERIFIER_TOKEN, useExisting: TokenService },
    { provide: TOKEN_REVOKER_TOKEN, useExisting: TokenService },
  ],
  exports: [
    TOKEN_ISSUER_TOKEN,
    TOKEN_VERIFIER_TOKEN,
    TOKEN_REVOKER_TOKEN,
    ACCOUNT_LOCKOUT_POLICY_TOKEN,
    TokenService,
    AccountLockoutService,
    JwtModule,
  ],
})
export class AuthTokensModule {}
