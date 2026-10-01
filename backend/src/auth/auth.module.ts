import { CacheModule } from '../cache/cache.module';
import { AuditModule } from '../audit/audit.module';
import { Module } from '@nestjs/common';

import { AuthController } from './auth.controller';

// Step 5 — Five focused domain sub-modules; the aggregator owns nothing
// but the cross-cutting `AuthController` and the public export contract.
import { AuthCoreModule } from './modules/auth-core.module';
import { LocalAuthModule } from './modules/local-auth.module';
import { SamlAuthModule } from './modules/saml-auth.module';
import { TwoFactorAuthModule } from './modules/two-factor-auth.module';
import { SessionsModule } from './modules/sessions.module';

/**
 * Step 5 — Aggregator `AuthModule`.
 *
 * Composes the five focused sub-modules into a single bounded context.
 * The aggregator itself holds **no providers** beyond the cross-cutting
 * `AuthController`; every concrete service lives inside its owning
 * sub-module.
 *
 * EXPORT LOCKDOWN: this surface MUST stay limited to ISP tokens and the
 * two re-usable guards. Concrete classes (TokenService, LoginCoordinator,
 * SAMLAuthenticator, etc.) are sealed behind the sub-module boundary —
 * external modules consume the interfaces via the tokens.
 */
@Module({
  imports: [
    CacheModule,
    AuditModule,
    AuthCoreModule,
    LocalAuthModule,
    SamlAuthModule,
    TwoFactorAuthModule,
    SessionsModule,
  ],
  controllers: [AuthController],
  // Nest re-exports imported modules; their tokens are not local providers.
  exports: [
    AuthCoreModule,
    LocalAuthModule,
    SamlAuthModule,
    TwoFactorAuthModule,
  ],
})
export class AuthModule {}
