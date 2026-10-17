import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import Stripe from 'stripe';
import { Organization } from '../organizations/entities/organization.entity';
import { TenantRepositoryFactory } from '../core/tenant';
import { AuditLogsService } from '../audit/audit-logs.service';
import { BillingService } from './billing.service';
import { StripeWebhookService } from './services/stripe-webhook.service';

describe('D1 legacy direct billing callback containment', () => {
  let service: BillingService;
  const repo = { findOneBy: jest.fn(), save: jest.fn() };
  const audit = { log: jest.fn() };
  const events = { emit: jest.fn() };
  const secret = 'whsec_d1_unit_legacy';
  const raw = Buffer.from(
    '{ "id":"evt_d1_legacy", "type":"customer.subscription.updated", "data":{"object":{"id":"sub_synthetic","customer":"cus_synthetic","status":"active"}} }',
  );
  const signature = () =>
    Stripe.webhooks.generateTestHeaderString({
      payload: raw.toString(),
      secret,
    });
  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        BillingService,
        StripeWebhookService,
        {
          provide: ConfigService,
          useValue: new ConfigService({
            STRIPE_SECRET_KEY: 'sk_test_d1_synthetic',
            STRIPE_WEBHOOK_SECRET: secret,
          }),
        },
        { provide: getRepositoryToken(Organization), useValue: {} },
        { provide: TenantRepositoryFactory, useValue: { create: () => repo } },
        { provide: AuditLogsService, useValue: audit },
        { provide: EventEmitter2, useValue: events },
      ],
    }).compile();
    service = module.get(BillingService);
  });
  it('authenticates real SDK bytes but denies before any financial dispatch', async () => {
    await expect(service.handleWebhook(signature(), raw)).rejects.toThrow(
      'BILLING_CALLBACK_UNAVAILABLE',
    );
    expect(repo.findOneBy).not.toHaveBeenCalled();
    expect(repo.save).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });
  it('rejects parsed or changed bodies and never falls through to old handlers', () => {
    expect(() =>
      service.handleWebhook(signature(), JSON.parse(raw.toString()) as unknown),
    ).toThrow('Original webhook bytes');
    expect(() =>
      service.handleWebhook(
        signature(),
        Buffer.concat([raw, Buffer.from(' ')]),
      ),
    ).toThrow('Invalid Stripe');
    expect(repo.save).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });
});
