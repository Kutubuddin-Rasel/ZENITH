import { Test } from '@nestjs/testing';
import { ModulesContainer } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { AuthTokensModule } from '../modules/auth-tokens.module';
import { ACCOUNT_LOCKOUT_POLICY_TOKEN } from '../constants/auth.tokens';
import { AccountLockoutService } from '../services/core/account-lockout.service';

// Registered export scanning (not provider boot or DB certification).
// This fails at ACCOUNT_LOCKOUT_POLICY_TOKEN on the reviewed A2 tree.
describe('Application module exports', () => {
  it('accepts the actual imported auth capability owners', async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile({ preview: true });
    expect(module).toBeDefined();
    const owners = [...module.get(ModulesContainer).values()].filter((owner) =>
      owner.providers.has(ACCOUNT_LOCKOUT_POLICY_TOKEN),
    );
    expect(owners).toHaveLength(1);
    expect(owners[0].metatype).toBe(AuthTokensModule);
    const binding = owners[0].providers.get(ACCOUNT_LOCKOUT_POLICY_TOKEN)!;
    expect(binding.isAlias).toBe(true);
    expect(binding.getCtorMetadata()?.[0].token).toBe(AccountLockoutService);
    // Preview creates no provider resources. Calling close would invoke
    // lifecycle hooks on unconstructed prototypes, rather than test teardown.
  });
});
