import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { CookieService } from './cookie.service';

const service = new CookieService(
  new ConfigService({
    NODE_ENV: 'test',
    app: {
      frontendUrl: 'http://127.0.0.1:31001',
      cors: { additionalOrigins: [/^https:\/\/browser\.example\.invalid$/] },
    },
  }),
);
describe('Cookie CSRF origin authority', () => {
  it.each([
    ['approved Origin', { origin: 'http://127.0.0.1:31001' }, true],
    [
      'approved Referer',
      { referer: 'http://127.0.0.1:31001/account?tab=security' },
      true,
    ],
    ['configured pattern', { origin: 'https://browser.example.invalid' }, true],
    ['hostile', { origin: 'https://attacker.example.invalid' }, false],
    ['missing', {}, false],
    ['null', { origin: 'null' }, false],
    [
      'multiple origins',
      { origin: 'http://127.0.0.1:31001 https://attacker.example.invalid' },
      false,
    ],
    ['origin path', { origin: 'http://127.0.0.1:31001/path' }, false],
    ['credentials', { origin: 'http://attacker@127.0.0.1:31001' }, false],
    [
      'malformed origin dominates good referer',
      { origin: 'null', referer: 'http://127.0.0.1:31001/' },
      false,
    ],
    ['wrong scheme', { origin: 'ftp://127.0.0.1:31001' }, false],
    [
      'forwarded host cannot grant origin',
      {
        origin: 'https://attacker.example.invalid',
        'x-forwarded-host': '127.0.0.1:31001',
      },
      false,
    ],
  ])('%s', (_label, headers, expected) => {
    expect(service.validateCsrfOrigin({ headers } as Request)).toBe(expected);
  });
});
