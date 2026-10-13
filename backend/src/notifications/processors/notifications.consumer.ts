import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { BriefingService } from '../services/briefing.service';
import { SmartDigestService } from '../services/smart-digest.service';
import { Logger } from '@nestjs/common';

@Processor('notifications')
export class NotificationsConsumer extends WorkerHost {
  private readonly logger = new Logger(NotificationsConsumer.name);

  constructor(
    private readonly briefingService: BriefingService,
    private readonly smartDigestService: SmartDigestService,
  ) {
    super();
  }

  async process(
    _job: Job<{ userId: string }, unknown, string>,
  ): Promise<{ status: 'skipped'; reason: string }> {
    return Promise.resolve({
      status: 'skipped' as const,
      reason:
        'NOTIFICATION_DISPATCH_UNAVAILABLE: Background audience authority is not approved',
    });
  }
}
