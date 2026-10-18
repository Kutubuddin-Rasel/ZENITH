import { ENCRYPTION_SERVICE_TOKEN } from '../common/constants/encryption.tokens';
import type { IEncryptionService } from '../common/interfaces/encryption.interfaces';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Inject, Logger } from '@nestjs/common';
import {
  EMAIL_COMPOSER_REGISTRY_TOKEN,
  EMAIL_TRANSPORT_TOKEN,
} from './constants/email.tokens';
import {
  EMAIL_JOB_NAMES,
  EMAIL_QUEUE_NAME,
  EmailDeliveryReceipt,
  ProtectedEmailJobData,
  IEmailComposerRegistry,
  IEmailTransport,
} from './interfaces/email.interfaces';

// ============================================================================
// EMAIL PROCESSOR (CONSUMER)
//
// Two lines of real work: compose, then deliver. Everything it used to do
// inline now lives behind a contract —
//
//   job name → composer   : `IEmailComposerRegistry` (O(1), Open/Closed)
//   payload  → OutboundEmail : the composers (per-type copy + escaping)
//   OutboundEmail → sent  : `IEmailTransport` (the Resend seam)
//   URL allowlist         : `EmailLinkPolicy` + pure `link-policy.util`
//
// That matters beyond tidiness: this class previously constructed its own
// `Resend` client, which made the worker impossible to unit-test without
// network access, and buried the outbound-link security policy in private
// methods with no test coverage at all.
//
// EXTENSIBILITY — adding an email type:
//   1. Add a payload member to the `EmailJobData` union (with its `type` tag)
//   2. Add a composer class + one line in the registry
//   3. Add a .hbs template
//   Zero changes to this file.
//
// RETRY: inherits CoreQueueModule defaults (3 attempts, exp backoff 1s→2s→4s).
// A throw from compose or deliver is a RETRY signal — never swallow one here.
// ============================================================================

@Processor(EMAIL_QUEUE_NAME)
export class EmailProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailProcessor.name);

  constructor(
    @Inject(EMAIL_COMPOSER_REGISTRY_TOKEN)
    private readonly composers: IEmailComposerRegistry,
    @Inject(EMAIL_TRANSPORT_TOKEN)
    private readonly transport: IEmailTransport,
    @Inject(ENCRYPTION_SERVICE_TOKEN)
    private readonly encryption: IEncryptionService,
  ) {
    super();
  }

  async process(
    job: Job<ProtectedEmailJobData, EmailDeliveryReceipt, string>,
  ): Promise<
    EmailDeliveryReceipt | { status: 'skipped'; reason: string } | undefined
  > {
    if (
      job.name === EMAIL_JOB_NAMES.SEND_REPORT ||
      job.name === EMAIL_JOB_NAMES.SEND_GENERIC ||
      job.data.type === EMAIL_JOB_NAMES.SEND_REPORT ||
      job.data.type === EMAIL_JOB_NAMES.SEND_GENERIC
    ) {
      return {
        status: 'skipped',
        reason:
          'PRIVATE_DELIVERY_UNAVAILABLE: Recipient authority is not defined',
      };
    }
    const composer = this.composers.resolve(job.name);
    if (!composer) {
      this.logger.warn('Unknown email job type');
      return undefined;
    }
    try {
      const stored = job.data;
      if (
        job.name !== stored.type ||
        (stored.type === EMAIL_JOB_NAMES.SEND_INVITATION &&
          (typeof stored.encryptedInviteLink !== 'string' ||
            !stored.encryptedInviteLink)) ||
        (stored.type === EMAIL_JOB_NAMES.SEND_TOKEN_LINK &&
          (typeof stored.encryptedLink !== 'string' || !stored.encryptedLink))
      )
        throw new Error('Protected account link unavailable');
      const data =
        stored.type === EMAIL_JOB_NAMES.SEND_INVITATION
          ? {
              ...stored,
              inviteLink: this.encryption.decrypt(stored.encryptedInviteLink),
            }
          : stored.type === EMAIL_JOB_NAMES.SEND_TOKEN_LINK
            ? { ...stored, link: this.encryption.decrypt(stored.encryptedLink) }
            : stored;
      const message = await composer.compose(data);
      const receipt = await this.transport.deliver(message);
      this.logger.log('Account email delivered');
      return receipt;
    } catch {
      // BullMQ retains the thrown error and stack on every retry.
      throw new Error('ACCOUNT_EMAIL_DELIVERY_FAILED');
    }
  }
}
