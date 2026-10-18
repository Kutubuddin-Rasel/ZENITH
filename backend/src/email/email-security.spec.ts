import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import type { Job } from 'bullmq';
import { EncryptionService } from '../common/services/encryption.service';
import { EmailProcessor } from './email.processor';
import type {
  ProtectedEmailJobData,
  EmailDeliveryReceipt,
  IEmailComposerRegistry,
  IEmailTransport,
} from './interfaces/email.interfaces';

function encryption(key = 'cd'.repeat(32)) {
  const service = new EncryptionService(
    new ConfigService({ ENCRYPTION_KEY: key }),
  );
  service.onModuleInit();
  return service;
}

describe('D2 protected account-message consumption', () => {
  const clear = randomBytes(32).toString('base64url');
  const compose = jest.fn().mockResolvedValue({
    to: 'synthetic@example.invalid',
    subject: 'Verification',
    html: 'synthetic',
  });
  const deliver = jest.fn().mockResolvedValue({
    messageId: 'synthetic',
    recipient: 'synthetic@example.invalid',
    sentAt: new Date().toISOString(),
  });
  const registry: IEmailComposerRegistry = { resolve: () => ({ compose }) };
  const transport: IEmailTransport = { deliver };
  beforeEach(() => {
    compose.mockClear();
    deliver.mockClear();
  });
  it('decrypts a local copy without replacing the persisted protected job payload', async () => {
    const data: ProtectedEmailJobData = {
      type: 'send-token-link',
      to: 'synthetic@example.invalid',
      purpose: 'email-verification',
      expiresIn: '1 hour',
      encryptedLink: encryption().encrypt(clear),
    };
    const before = JSON.stringify(data);
    await new EmailProcessor(registry, transport, encryption()).process({
      name: data.type,
      data,
    } as Job<ProtectedEmailJobData, EmailDeliveryReceipt, string>);
    expect(compose).toHaveBeenCalledWith(
      expect.objectContaining({ link: clear }),
    );
    expect(JSON.stringify(data)).toBe(before);
    expect(JSON.stringify(data).includes(clear)).toBe(false);
    expect(deliver).toHaveBeenCalledTimes(1);
  });
  it.each(['missing', 'plaintext', 'wrong-key'])(
    'fails closed for %s without compose or delivery',
    async (scenario) => {
      const encryptedLink =
        scenario === 'missing'
          ? undefined
          : scenario === 'plaintext'
            ? clear
            : encryption('ab'.repeat(32)).encrypt(clear);
      const job = {
        name: 'send-token-link',
        data: {
          type: 'send-token-link',
          to: 'synthetic@example.invalid',
          purpose: 'email-verification',
          expiresIn: '1 hour',
          encryptedLink,
        },
      } as Job<ProtectedEmailJobData, EmailDeliveryReceipt, string>;
      await expect(
        new EmailProcessor(registry, transport, encryption()).process(job),
      ).rejects.toThrow('ACCOUNT_EMAIL_DELIVERY_FAILED');
      expect(compose).not.toHaveBeenCalled();
      expect(deliver).not.toHaveBeenCalled();
    },
  );
});
