import { ConfigService } from '@nestjs/config';
import { randomBytes, createCipheriv } from 'crypto';
import { EncryptionService } from '../../common/services/encryption.service';
import { EncryptionConfigService } from './encryption-config.service';
import { KeyDerivationService } from './key-derivation.service';
import { SymmetricCipherService } from './symmetric-cipher.service';
import { EncryptionAuditLogger } from '../interfaces/encryption.interfaces';

const config = (values: Record<string, unknown>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;
const key = 'cd'.repeat(32),
  old = 'ab'.repeat(32);
const audit: EncryptionAuditLogger = {
  logEncryption: jest.fn(),
  logDecryption: jest.fn(),
  logEncryptionFailure: jest.fn(),
  logDecryptionFailure: jest.fn(),
  logKeyRotationInitiated: jest.fn(),
  logKeyRotationCompleted: jest.fn(),
};
function credential(value = key) {
  const service = new EncryptionService(config({ ENCRYPTION_KEY: value }));
  service.onModuleInit();
  return service;
}
function cipher(
  values: Record<string, unknown> = { ENCRYPTION_MASTER_KEY: key },
) {
  const settings = new EncryptionConfigService(config(values));
  return new SymmetricCipherService(
    settings,
    new KeyDerivationService(settings),
    audit,
  );
}

describe('D2 existing encryption compatibility', () => {
  it('reads the accepted unversioned credential algorithm across fresh service instances without rewriting bytes', () => {
    const clear = randomBytes(32).toString('base64url');
    const iv = randomBytes(16),
      writer = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
    const encrypted = Buffer.concat([
      writer.update(clear, 'utf8'),
      writer.final(),
    ]);
    const stored = `${iv.toString('base64')}:${writer.getAuthTag().toString('base64')}:${encrypted.toString('base64')}`;
    expect(credential().decrypt(stored)).toBe(clear);
    expect(credential().decrypt(credential().encrypt(clear))).toBe(clear);
  });
  it.each(['', 'g'.repeat(64), 'ab'.repeat(31), `${key}00`, `${key} `])(
    'rejects unavailable or malformed credential key case %#',
    (value) => {
      expect(() => credential(value)).toThrow();
    },
  );
  it('rejects wrong keys, tampering, malformed base64 and plaintext without fallback', () => {
    const stored = credential().encrypt('synthetic-only');
    expect(() => credential(old).decrypt(stored)).toThrow(
      'Credential decryption failed',
    );
    const fields = stored.split(':');
    fields[2] = Buffer.from('tampered').toString('base64');
    for (const input of [
      fields.join(':'),
      'plain-secret',
      stored + ':v2',
      stored.replace(/=/, '!'),
    ])
      expect(() => credential().decrypt(input)).toThrow();
  });
  it('preserves the existing optional empty credential contract', () => {
    expect(credential().encrypt('')).toBe('');
    expect(credential().decrypt('')).toBe('');
  });
  it('keeps absent non-production master-key operations unavailable without creating temporary ciphertext', () => {
    const settings = new EncryptionConfigService(
      config({ NODE_ENV: 'development' }),
    );
    expect(settings.isMasterKeyPersisted()).toBe(false);
    expect(() => settings.getMasterKey()).toThrow('unavailable');
    expect(() => cipher({ NODE_ENV: 'test' }).encrypt('synthetic')).toThrow(
      'Encryption failed',
    );
  });
  it.each([
    { NODE_ENV: 'production' },
    { ENCRYPTION_MASTER_KEY: 'z'.repeat(64) },
    { ENCRYPTION_MASTER_KEY: key, ENCRYPTION_KEY_VERSION: '1junk' },
    { ENCRYPTION_MASTER_KEY: key, ENCRYPTION_KEY_VERSION: 0 },
    { ENCRYPTION_MASTER_KEY: key, ENCRYPTION_KEY_VERSION: true },
    { ENCRYPTION_MASTER_KEY: key, ENCRYPTION_RETIRED_KEYS: 'bad' },
    { ENCRYPTION_MASTER_KEY: key, ENCRYPTION_RETIRED_KEYS: `1:${old}` },
    {
      ENCRYPTION_MASTER_KEY: key,
      ENCRYPTION_RETIRED_KEYS: `2:${old},2:${key}`,
    },
  ])(
    'rejects invalid master/version/retired configuration case %#',
    (values) => {
      expect(() => new EncryptionConfigService(config(values))).toThrow();
    },
  );
  it('reads actual hex/AAD versioned and unversioned envelopes with the retained compatible key', () => {
    const prior = cipher({ ENCRYPTION_MASTER_KEY: old });
    const stored = prior.encrypt('synthetic-compatible');
    const reader = cipher({
      ENCRYPTION_MASTER_KEY: key,
      ENCRYPTION_KEY_VERSION: 2,
      ENCRYPTION_RETIRED_KEYS: `1:${old}`,
    });
    expect(
      reader.decrypt(
        stored.encrypted,
        stored.iv,
        stored.tag!,
        undefined,
        undefined,
        1,
      ),
    ).toMatchObject({ success: true, decrypted: 'synthetic-compatible' });
    expect(
      reader.decrypt(stored.encrypted, stored.iv, stored.tag!),
    ).toMatchObject({ success: true, decrypted: 'synthetic-compatible' });
    expect(() =>
      reader.decrypt(
        stored.encrypted,
        stored.iv,
        stored.tag!,
        undefined,
        undefined,
        999,
      ),
    ).toThrow('Unknown encryption key version');
    expect(
      cipher().decrypt(stored.encrypted, stored.iv, stored.tag!).success,
    ).toBe(false);
    expect(
      prior.decrypt(stored.encrypted, stored.iv, '00'.repeat(16)).success,
    ).toBe(false);
  });
  it('rejects explicit empty keys and failed protected object fields', () => {
    expect(() => cipher().encrypt('synthetic', '')).toThrow();
    expect(
      cipher().decrypt('00', '00'.repeat(16), '00'.repeat(16), '').success,
    ).toBe(false);
    expect(() =>
      cipher().decryptObject({ secret: 'plaintext' }, ['secret']),
    ).toThrow('Protected field decryption failed');
    expect(() =>
      cipher().decryptObject({ secret: { arbitrary: 'plaintext' } }, [
        'secret',
      ]),
    ).toThrow('Protected field decryption failed');
    const protectedObject = cipher().encryptObject(
      { secret: 'synthetic-only' },
      ['secret'],
    );
    expect(cipher().decryptObject(protectedObject, ['secret'])).toEqual({
      secret: 'synthetic-only',
    });
  });
  it.each([NaN, Infinity, -1, 1.5])(
    'rejects malformed persisted key version case %#',
    (version) => {
      const settings = new EncryptionConfigService(
        config({ ENCRYPTION_MASTER_KEY: key }),
      );
      expect(() =>
        new KeyDerivationService(settings).getKeyForVersion(version),
      ).toThrow('Invalid encryption key version');
    },
  );
});
