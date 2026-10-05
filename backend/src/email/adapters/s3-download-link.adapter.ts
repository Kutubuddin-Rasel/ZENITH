// src/email/adapters/s3-download-link.adapter.ts
import { Inject, Injectable } from '@nestjs/common';
import {
  REPORT_S3_FACTORY,
  ReportS3Factory,
} from '../../attachments/storage/report-s3.provider';
import { DownloadLinkPort } from '../ports/download-link.port';

/**
 * Binds `DownloadLinkPort` to the concrete S3/MinIO provider.
 *
 * WHY THE CONCRETE PROVIDER AND NOT `FILE_STORAGE_PROVIDER`: the generic
 * storage token resolves by `STORAGE_PROVIDER` config, which in a `local`
 * deployment yields `LocalDiskProvider` — whose `getDownloadUrl` returns a
 * filesystem path, useless in an email. Report artifacts are always written to
 * S3 by `ScheduledReportsProcessor.uploadStream` (an S3-only method), so the
 * read side must resolve against the same backend. Pairing them is correct, not
 * a shortcut.
 *
 * Construction is deferred until a report link is requested, so non-report
 * email and local attachment bootstrap need no S3-only configuration.
 *
 * ponytail: hardcoded to S3 because report upload is hardcoded to S3. If
 * reports ever writes through `FILE_STORAGE_PROVIDER`, change both together.
 */
@Injectable()
export class S3DownloadLinkAdapter extends DownloadLinkPort {
  constructor(
    @Inject(REPORT_S3_FACTORY)
    private readonly reportS3: ReportS3Factory,
  ) {
    super();
  }

  async createDownloadUrl(key: string, ttlSeconds: number): Promise<string> {
    return this.reportS3().getDownloadUrl(key, ttlSeconds);
  }
}
