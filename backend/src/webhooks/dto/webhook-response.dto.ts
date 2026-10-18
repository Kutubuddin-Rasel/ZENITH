import { publicFields } from '../../common/serialization/public-view';
import {
  WEBHOOK_PUBLIC_FIELDS,
  type Webhook,
} from '../entities/webhook.entity';
import {
  WEBHOOK_LOG_PUBLIC_FIELDS,
  type WebhookLog,
} from '../entities/webhook-log.entity';

export function toWebhookResponse(webhook: Webhook) {
  return publicFields(webhook, WEBHOOK_PUBLIC_FIELDS);
}
export function toWebhookLogResponse(log: WebhookLog) {
  return publicFields(log, WEBHOOK_LOG_PUBLIC_FIELDS);
}
