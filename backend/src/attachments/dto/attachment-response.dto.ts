import {
  publicFileFields,
  safeFileDisplayName,
} from '../../common/serialization/public-view';
import type {
  AttachmentView,
  AttachmentHistoryView,
} from '../interfaces/attachments.interfaces';

export const ATTACHMENT_PUBLIC_FIELDS = [
  'id',
  'projectId',
  'issueId',
  'releaseId',
  'sprintId',
  'commentId',
  'uploaderId',
  'originalName',
  'fileSize',
  'mimeType',
  'createdAt',
] as const;
export const HISTORY_PUBLIC_FIELDS = [
  'id',
  'projectId',
  'attachmentId',
  'originalName',
  'action',
  'performedById',
  'fileSize',
  'mimeType',
  'createdAt',
] as const;

export const safeAttachmentName = safeFileDisplayName;
export function attachmentResponse(value: AttachmentView) {
  return publicFileFields(value, ATTACHMENT_PUBLIC_FIELDS);
}
export function attachmentHistoryResponse(value: AttachmentHistoryView) {
  return publicFileFields(value, HISTORY_PUBLIC_FIELDS);
}
