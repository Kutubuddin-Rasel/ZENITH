import {
  BadRequestException,
  Injectable,
  NotImplementedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';

@Injectable()
export class StripeWebhookService {
  constructor(private readonly config: ConfigService) {}

  verifyWebhook(
    signature: unknown,
    rawBody: unknown,
  ): { eventId: string; eventType: string } {
    const secret = this.config.get<string>('STRIPE_WEBHOOK_SECRET');
    if (!secret)
      throw new ServiceUnavailableException(
        'Stripe webhook configuration unavailable',
      );
    if (
      !Buffer.isBuffer(rawBody) ||
      !rawBody.length ||
      rawBody.length > 1_048_576 ||
      typeof signature !== 'string'
    )
      throw new BadRequestException(
        'Original webhook bytes and signature are required',
      );
    const parts = signature.split(',').map((part) => part.trim());
    const times = parts.filter((part) => part.startsWith('t='));
    const digests = parts.filter((part) => /^v1=[a-fA-F0-9]{64}$/.test(part));
    if (
      times.length !== 1 ||
      !/^t=[1-9]\d{0,12}$/.test(times[0]) ||
      !digests.length
    )
      throw new BadRequestException('Invalid Stripe webhook signature');
    const timestamp = Number(times[0].slice(2));
    if (
      !Number.isSafeInteger(timestamp) ||
      Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300
    )
      throw new BadRequestException('Invalid Stripe webhook timestamp');
    try {
      const event = Stripe.webhooks.constructEvent(
        rawBody,
        signature,
        secret,
        300,
      );
      if (
        typeof event.id !== 'string' ||
        !event.id.startsWith('evt_') ||
        event.id.length > 255 ||
        typeof event.type !== 'string' ||
        !event.type ||
        event.type.length > 255
      )
        throw new Error('Invalid event identity');
      return { eventId: event.id, eventType: event.type };
    } catch {
      throw new BadRequestException(
        'Invalid Stripe webhook signature or payload',
      );
    }
  }

  handleWebhook(signature: unknown, rawBody: unknown): Promise<never> {
    this.verifyWebhook(signature, rawBody);
    // No approved durable billing receipt/global principal: never acknowledge discarded effects.
    return Promise.reject(
      new NotImplementedException(
        'BILLING_CALLBACK_UNAVAILABLE: Durable billing acceptance requires D-17/F4',
      ),
    );
  }
}
