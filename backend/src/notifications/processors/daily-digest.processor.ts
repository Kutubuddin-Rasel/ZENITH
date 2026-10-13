import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { BriefingService } from '../services/briefing.service';

@Injectable()
export class DailyDigestProcessor {
  private readonly logger = new Logger(DailyDigestProcessor.name);

  constructor(
    @InjectQueue('notifications') private readonly notificationsQueue: Queue,
    private readonly briefingService: BriefingService,
  ) {}

  // Run at 8:00 AM every day
  @Cron(CronExpression.EVERY_DAY_AT_8AM)
  async scheduleBriefings() {
    this.logger.warn(
      'Notification dispatch unavailable: background authority is not approved',
    );
    return Promise.resolve();
  }

  // This should ideally be in a separate Processor class with @Processor
  // But for simplicity/plan we can handle logic here or let a consumer handle it.
  // We need a consumer for 'notifications' queue.
}
