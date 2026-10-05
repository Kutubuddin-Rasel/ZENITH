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

describe('Two-factor issuance boundary', () => {
  it('never issues final credentials, final login audit or cookies before 2FA completes', async () => {
    const coordinator = { login: jest.fn() };
    const cookie = { setRefreshTokenCookie: jest.fn() };
    const module = await Test.createTestingModule({
      providers: [
        { provide: LoginCoordinator, useValue: coordinator },
        { provide: RegistrationService, useValue: {} },
        {
          provide: TokenService,
          useValue: {
            issueTwoFactorSession: () => Promise.resolve('pending-only'),
          },
        },
        { provide: CookieService, useValue: cookie },
        { provide: ACCOUNT_LOCKOUT_POLICY_TOKEN, useValue: {} },
        {
          provide: TWO_FACTOR_SECRET_STORE_TOKEN,
          useValue: { isEnabled: () => Promise.resolve(true) },
        },
        { provide: TWO_FACTOR_VERIFIER_TOKEN, useValue: {} },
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
    const response = await controller.login(
      {
        user: {
          id: 'user',
          email: 'a@example.invalid',
          name: 'A',
          isSuperAdmin: false,
          isActive: true,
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
});
