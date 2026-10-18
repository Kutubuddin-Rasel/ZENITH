import { publicFields } from '../../common/serialization/public-view';
import type { Integration } from '../entities/integration.entity';
import type { SyncLog } from '../entities/sync-log.entity';

export const INTEGRATION_PUBLIC_FIELDS = [
  'id',
  'name',
  'type',
  'config',
  'organizationId',
  'isActive',
  'healthStatus',
  'installationId',
  'accountType',
  'accountLogin',
  'isLegacyOAuth',
  'lastSyncAt',
  'lastErrorAt',
  'lastErrorMessage',
  'createdAt',
  'updatedAt',
] as const;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function publicIntegrationConfig(
  value: unknown,
): Record<string, unknown> {
  const config = record(value);
  const output: Record<string, unknown> = {};
  for (const field of [
    'channels',
    'repositories',
    'projects',
    'boards',
  ] as const) {
    if (Array.isArray(config[field]))
      output[field] = config[field].filter(
        (item: unknown) => typeof item === 'string',
      );
  }
  for (const field of ['calendarId', 'driveFolderId', 'teamId'] as const) {
    if (typeof config[field] === 'string') output[field] = config[field];
  }
  const sync = record(config.syncSettings);
  if (Object.keys(sync).length)
    output.syncSettings = {
      enabled: sync.enabled === true,
      frequency:
        typeof sync.frequency === 'string' &&
        ['realtime', 'hourly', 'daily'].includes(sync.frequency)
          ? sync.frequency
          : 'daily',
      batchSize:
        typeof sync.batchSize === 'number' &&
        Number.isSafeInteger(sync.batchSize) &&
        sync.batchSize > 0
          ? sync.batchSize
          : 1,
    };
  const notifications = record(config.notifications);
  if (Object.keys(notifications).length)
    output.notifications = {
      enabled: notifications.enabled === true,
      channels: Array.isArray(notifications.channels)
        ? notifications.channels.filter((v: unknown) => typeof v === 'string')
        : [],
      events: Array.isArray(notifications.events)
        ? notifications.events.filter((v: unknown) => typeof v === 'string')
        : [],
    };
  return output;
}

export function publicIntegrationError(value: unknown): string | null {
  return value
    ? 'Integration operation failed. Check configuration or reconnect.'
    : null;
}

export function toIntegrationResponse(integration: Integration) {
  return {
    ...publicFields(integration, INTEGRATION_PUBLIC_FIELDS),
    config: publicIntegrationConfig(integration.config),
    lastErrorMessage: publicIntegrationError(integration.lastErrorMessage),
  };
}

export type IntegrationResponseDto = ReturnType<typeof toIntegrationResponse>;

export function toSyncLogResponse(log: SyncLog) {
  const details = record(log.details);
  const counters = Object.fromEntries(
    [
      'recordsProcessed',
      'recordsCreated',
      'recordsUpdated',
      'recordsDeleted',
      'errorsCount',
      'duration',
    ]
      .filter(
        (field) =>
          typeof details[field] === 'number' &&
          Number.isFinite(details[field]) &&
          details[field] >= 0,
      )
      .map((field) => [field, details[field]]),
  );
  return {
    ...publicFields(log, [
      'id',
      'integrationId',
      'operation',
      'status',
      'startedAt',
      'completedAt',
      'createdAt',
    ]),
    error: log.error ? 'Integration synchronization failed' : null,
    details: log.details ? counters : null,
  };
}
