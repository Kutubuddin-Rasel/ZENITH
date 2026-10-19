import { publicFileFields } from '../../common/serialization/public-view';
import type { ReleaseAttachment } from '../entities/release-attachment.entity';

export const RELEASE_ATTACHMENT_PUBLIC_FIELDS = [
  'id',
  'releaseId',
  'uploaderId',
  'fileSize',
  'mimeType',
  'createdAt',
] as const;
export function releaseAttachmentResponse(value: ReleaseAttachment) {
  return publicFileFields(value, RELEASE_ATTACHMENT_PUBLIC_FIELDS);
}
