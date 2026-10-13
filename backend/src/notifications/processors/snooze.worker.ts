import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Inject, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  INotificationInbox,
  INotificationRouter,
} from '../interfaces/notifications.interfaces';
import {
  NOTIFICATION_INBOX_TOKEN,
  NOTIFICATION_ROUTER_TOKEN,
} from '../constants/notifications.tokens';

/**
 * Snooze Worker
 * Handles scheduled unsnooze jobs for notifications
 */
@Processor('notifications')
export class SnoozeWorker extends WorkerHost {
  private readonly logger = new Logger(SnoozeWorker.name);

  constructor(
    @Inject(NOTIFICATION_INBOX_TOKEN)
    private readonly inbox: INotificationInbox,
    @Inject(NOTIFICATION_ROUTER_TOKEN)
    private readonly router: INotificationRouter,
    @InjectQueue('notifications') private readonly notificationQueue: Queue,
  ) {
    super();
  }

  async process(
    _job: Job<{ notificationId: string; action: string }>,
  ): Promise<{ status: 'skipped'; reason: string }> {
    return Promise.resolve({
      status: 'skipped' as const,
      reason:
        'NOTIFICATION_DISPATCH_UNAVAILABLE: Background authority is not approved',
    });
  }

  /**
   * Schedule unsnooze job with BullMQ delay
   */
  async scheduleUnsnooze(
    _notificationId: string,
    _delayMs: number,
  ): Promise<void> {
    this.logger.warn(
      'Notification dispatch unavailable: background authority is not approved',
    );
    return Promise.resolve();
  }

  /**
   * Cron job to check for due snoozed notifications
   * Fallback for BullMQ delays - runs every 5 minutes
   */
  @Cron('*/5 * * * *')
  async checkDueSnoozedNotifications(): Promise<void> {
    this.logger.warn(
      'Notification dispatch unavailable: background authority is not approved',
    );
    return Promise.resolve();
  }
}
