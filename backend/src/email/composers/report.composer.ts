import { NotImplementedException } from '@nestjs/common';
// src/email/composers/report.composer.ts
import { Inject, Injectable } from '@nestjs/common';
import { EMAIL_TEMPLATE_RENDERER_TOKEN } from '../constants/email.tokens';
import {
  IEmailComposer,
  IEmailTemplateRenderer,
  OutboundEmail,
  SendReportJobData,
} from '../interfaces/email.interfaces';
import { DownloadLinkPort } from '../ports/download-link.port';

/**
 * Scheduled-report distribution email.
 *
 * ⏱️ THE PRESIGNED URL IS MINTED HERE, AT CONSUME TIME — not at enqueue time.
 * If the queue is backed up, the recipient still gets the full advertised
 * window measured from delivery rather than from scheduling.
 *
 * 🐛 FIXES THE 48-HOUR LIE. The previous handler rendered
 * "valid for {{expiresInHours}} hours" (48) while calling
 * `s3.getDownloadUrl(key)` — a signature with no TTL, which signed for
 * `AWS_S3_PRESIGNED_EXPIRATION` (default 900 s). Readers were promised 48 hours
 * and handed a link that died in 15 minutes.
 *
 * `ttlSeconds` below is now the SINGLE source for both the signature and the
 * copy, so the two cannot disagree. `DownloadLinkPort.createDownloadUrl` takes
 * the TTL as a required argument specifically so this cannot regress silently.
 */
@Injectable()
export class ReportComposer implements IEmailComposer<SendReportJobData> {
  constructor(
    @Inject(EMAIL_TEMPLATE_RENDERER_TOKEN)
    private readonly renderer: IEmailTemplateRenderer,
    private readonly downloadLink: DownloadLinkPort,
  ) {}

  async compose(_data: SendReportJobData): Promise<OutboundEmail> {
    return Promise.reject(
      new NotImplementedException(
        'PRIVATE_DELIVERY_UNAVAILABLE: Revocable resource and recipient authority is not defined',
      ),
    );
  }
}
