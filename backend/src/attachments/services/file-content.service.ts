import { FILE_CONTENT_POLICY } from '../constants/attachments.tokens';
import type { FileContentPolicy } from '../interfaces/attachments.interfaces';
import {
  BadRequestException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { detectFileContent } from '../config/magic-number-validator.config';
import { VirusScanningService } from './virus-scanning.service';

export const FILE_CONTENT_UNAVAILABLE =
  'FILE_CONTENT_UNAVAILABLE: Approved content and scanner policy is required (D-15)';
export const ATTACHMENT_MAX_FILE_SIZE = 10 * 1024 * 1024;

// D-15 has no approved production formats. Test fixture policy is injected only by tests.
export const unavailableContentPolicy: FileContentPolicy = Object.freeze({
  available: false,
  validate: () => {
    throw new ServiceUnavailableException(FILE_CONTENT_UNAVAILABLE);
  },
});

export function assertNotCancelled(signal?: AbortSignal): void {
  if (signal?.aborted)
    throw new ServiceUnavailableException('File operation cancelled');
}

@Injectable()
export class FileContentService {
  constructor(
    private readonly scanner: VirusScanningService,
    @Inject(FILE_CONTENT_POLICY) private readonly policy: FileContentPolicy,
  ) {}

  assertAvailable(): void {
    if (this.policy.available !== true)
      throw new ServiceUnavailableException(FILE_CONTENT_UNAVAILABLE);
  }

  async accept(
    input: Buffer,
    signal?: AbortSignal,
    claimedMime?: string,
  ): Promise<{ bytes: Buffer; mimeType: string }> {
    this.assertAvailable();
    assertNotCancelled(signal);
    if (
      !Buffer.isBuffer(input) ||
      input.length === 0 ||
      input.length > ATTACHMENT_MAX_FILE_SIZE
    )
      throw new BadRequestException('File content rejected');
    const bytes = Buffer.from(input);
    const detected = await detectFileContent(bytes);
    const mimeType = await this.policy.validate(bytes, detected);
    if (
      !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(mimeType) ||
      mimeType.length > 100 ||
      (detected && detected !== mimeType) ||
      (claimedMime && claimedMime !== mimeType)
    )
      throw new BadRequestException('File content rejected');
    assertNotCancelled(signal);
    const outcome = await this.scanner.scanBytes(bytes, signal);
    assertNotCancelled(signal);
    if (outcome === 'INFECTED')
      throw new UnprocessableEntityException('File content rejected');
    if (outcome !== 'CLEAN')
      throw new ServiceUnavailableException('File scanning unavailable');
    return { bytes, mimeType };
  }
}
