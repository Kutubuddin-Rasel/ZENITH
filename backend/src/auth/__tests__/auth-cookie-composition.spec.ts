import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { AuthCookieModule } from '../modules/auth-cookie.module';
import { CookieService } from '../services/cookie.service';

describe('Auth cookie provider ownership', () => {
  it('boots the real leaf provider once without importing the auth aggregate', async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ ignoreEnvFile: true }),
        AuthCookieModule,
      ],
    }).compile();
    try {
      const owner = module
        .select(AuthCookieModule)
        .get(CookieService, { strict: true });
      expect(owner).toBeInstanceOf(CookieService);
      expect(module.get(CookieService)).toBe(owner);
    } finally {
      await module.close();
    }
  });
});
