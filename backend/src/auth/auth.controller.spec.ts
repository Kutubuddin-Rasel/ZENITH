import { Test } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { LoginCoordinator } from './services/core/login-coordinator.service';
import { RegistrationService } from './services/core/registration.service';
import { TokenService } from './services/tokens/token.service';
import { CookieService } from './services/cookie.service';
import {
  ACCOUNT_LOCKOUT_POLICY_TOKEN,
  TWO_FACTOR_SECRET_STORE_TOKEN,
  TWO_FACTOR_VERIFIER_TOKEN,
} from './constants/auth.tokens';
import { Response } from 'express';

async function fixture() {
  const coordinator = {
    login: jest.fn().mockResolvedValue({
      access_token: 'access',
      refresh_token: 'refresh',
      user: { id: 'user' },
    }),
  };
  const cookie = { setRefreshTokenCookie: jest.fn() };
  const module = await Test.createTestingModule({
    providers: [
      { provide: LoginCoordinator, useValue: coordinator },
      {
        provide: RegistrationService,
        useValue: {
          findUserById: () =>
            Promise.resolve({ id: 'user', passwordVersion: 4 }),
        },
      },
      {
        provide: TokenService,
        useValue: {
          issueTwoFactorSession: () => Promise.resolve('pending-only'),
          verifyTwoFactorSession: () =>
            Promise.resolve({ userId: 'user', passwordVersion: 3 }),
        },
      },
      { provide: CookieService, useValue: cookie },
      { provide: ACCOUNT_LOCKOUT_POLICY_TOKEN, useValue: {} },
      {
        provide: TWO_FACTOR_SECRET_STORE_TOKEN,
        useValue: { isEnabled: () => Promise.resolve(true) },
      },
      {
        provide: TWO_FACTOR_VERIFIER_TOKEN,
        useValue: { verify: () => Promise.resolve(true) },
      },
    ],
  }).compile();
  // This method test exercises issuance ordering; registered HTTP guards are
  // exercised by the whole-app credential suite, not replaced here.
  const controller = new AuthController(
    module.get(LoginCoordinator),
    module.get(RegistrationService),
    module.get(TokenService),
    module.get(ACCOUNT_LOCKOUT_POLICY_TOKEN),
    module.get(TWO_FACTOR_SECRET_STORE_TOKEN),
    module.get(TWO_FACTOR_VERIFIER_TOKEN),
    module.get(CookieService),
  );
  return { controller, coordinator, cookie };
}

describe('Two-factor issuance boundary', () => {
  it('never issues final credentials, final login audit or cookies before 2FA completes', async () => {
    const { controller, coordinator, cookie } = await fixture();
    const response = await controller.login(
      {
        user: {
          id: 'user',
          email: 'a@example.invalid',
          name: 'A',
          isSuperAdmin: false,
          isActive: true,
          passwordVersion: 3,
        },
      },
      {} as Response,
    );
    expect(response).toMatchObject({
      requires2FA: true,
      twoFactorSessionToken: 'pending-only',
    });
    expect(coordinator.login).not.toHaveBeenCalled();
    expect(cookie.setRefreshTokenCookie).not.toHaveBeenCalled();
  });
  it('passes the verified pending generation to final issuance even if the user changed during OTP verification', async () => {
    const { controller, coordinator } = await fixture();
    await controller.verify2FALogin(
      { twoFactorSessionToken: 'pending-only', token: '123456' },
      {} as Response,
    );
    expect(coordinator.login).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'user', passwordVersion: 3 }),
    );
  });
});
