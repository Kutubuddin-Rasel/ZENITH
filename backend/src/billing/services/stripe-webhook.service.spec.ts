import {
  BadRequestException,
  NotImplementedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { StripeWebhookService } from './stripe-webhook.service';

describe('D1 Stripe ingress authenticity and F4 containment', () => {
  const secret = 'whsec_synthetic_unit_only';
  const raw = Buffer.from(
    '{ "id":"evt_d1_unit", "object":"event", "type":"checkout.session.completed", "data":{"object":{"customer":"cus_synthetic"}} }',
  );
  const cfg = { get: jest.fn() };
  const service = new StripeWebhookService(cfg as unknown as ConfigService);
  const sign = (
    payload = raw.toString(),
    timestamp = Math.floor(Date.now() / 1000),
    signingSecret = secret,
  ) =>
    Stripe.webhooks.generateTestHeaderString({
      payload,
      timestamp,
      secret: signingSecret,
    });
  beforeEach(() => {
    cfg.get.mockReset();
    cfg.get.mockReturnValue(secret);
  });

  it('verifies the actual SDK signature over original bytes without an API credential', () => {
    expect(service.verifyWebhook(sign(), raw)).toEqual({
      eventId: 'evt_d1_unit',
      eventType: 'checkout.session.completed',
    });
    expect(cfg.get).toHaveBeenCalledWith('STRIPE_WEBHOOK_SECRET');
    expect(cfg.get).not.toHaveBeenCalledWith('STRIPE_SECRET_KEY');
  });

  it('contains authenticated financial effects without falsely acknowledging acceptance', async () => {
    await expect(service.handleWebhook(sign(), raw)).rejects.toThrow(
      NotImplementedException,
    );
  });

  it.each([
    'missing',
    'malformed',
    'wrong-secret',
    'altered-body',
    'reserialized-body',
    'expired',
    'future',
    'bad-time',
  ])('rejects %s before any dispatch', (kind) => {
    const signature =
      kind === 'missing'
        ? undefined
        : kind === 'malformed'
          ? 'unsupported'
          : kind === 'wrong-secret'
            ? sign(undefined, undefined, 'whsec_other')
            : kind === 'expired'
              ? sign(undefined, Math.floor(Date.now() / 1000) - 301)
              : kind === 'future'
                ? sign(undefined, Math.floor(Date.now() / 1000) + 301)
                : kind === 'bad-time'
                  ? sign().replace(/t=\d+/, 't=NaN')
                  : sign();
    const body =
      kind === 'altered-body'
        ? Buffer.concat([raw, Buffer.from(' ')])
        : kind === 'reserialized-body'
          ? Buffer.from(JSON.stringify(JSON.parse(raw.toString()) as unknown))
          : raw;
    expect(() => service.verifyWebhook(signature, body)).toThrow(
      BadRequestException,
    );
  });

  it('rejects a missing configured endpoint secret', () => {
    cfg.get.mockReturnValue(undefined);
    expect(() => service.verifyWebhook(sign(), raw)).toThrow(
      ServiceUnavailableException,
    );
  });

  it('rejects a parsed object and excessive payload instead of reserializing', () => {
    expect(() =>
      service.verifyWebhook(sign(), JSON.parse(raw.toString()) as unknown),
    ).toThrow(BadRequestException);
    expect(() =>
      service.verifyWebhook(sign(), Buffer.alloc(1_048_577)),
    ).toThrow(BadRequestException);
  });
});
