import { Injectable, Inject, forwardRef } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  CACHE_LIST_TOKEN,
  CACHE_STORE_TOKEN,
} from '../../cache/constants/cache.tokens';
import {
  ICacheList,
  ICacheStore,
} from '../../cache/interfaces/cache.interfaces';
import { NotificationType } from '../entities/notification.entity';
import { NotificationCommandService } from './notification-command.service';
import { RecipientVisibilityService } from './recipient-visibility.service';

export interface StagedNotification {
  message: string;
  context: Record<string, unknown>;
  type: NotificationType;
  createdAt: Date;
}
const DEBOUNCE_DELAY_MS = 15 * 60 * 1000;

@Injectable()
export class SmartDigestService {
  constructor(
    @Inject(CACHE_LIST_TOKEN) private readonly cacheList: ICacheList,
    @Inject(CACHE_STORE_TOKEN) private readonly cacheStore: ICacheStore,
    @Inject(forwardRef(() => NotificationCommandService))
    private readonly router: NotificationCommandService,
    @InjectQueue('notifications') private readonly notificationQueue: Queue,
    private readonly visibility: RecipientVisibilityService,
  ) {}

  private async keys(userId: string) {
    const actor = await this.visibility.currentActor();
    return {
      staging: `notifications:staging:${actor.organizationId}:${userId}`,
      debounce: `notifications:debounce:${actor.organizationId}:${userId}`,
      jobId: `digest-${actor.organizationId}-${userId}`,
    };
  }

  async stageNotification(
    userId: string,
    item: StagedNotification,
  ): Promise<void> {
    await this.visibility.assertSender(item.context);
    if (!(await this.visibility.canReceive(userId, item.context))) return;
    const keys = await this.keys(userId);
    const first = !(await this.cacheStore.exists(keys.debounce));
    await this.cacheList.rpush(keys.staging, item, { ttl: 86400 });
    if (first && !(await this.notificationQueue.getJob(keys.jobId))) {
      await this.notificationQueue.add(
        'process-digest',
        { userId },
        {
          delay: DEBOUNCE_DELAY_MS,
          jobId: keys.jobId,
          removeOnComplete: true,
          removeOnFail: false,
        },
      );
      await this.cacheStore.set(keys.debounce, Date.now(), {
        ttl: DEBOUNCE_DELAY_MS / 1000,
      });
    }
  }

  async hasPending(userId: string): Promise<boolean> {
    return (await this.getPendingCount(userId)) > 0;
  }

  async getPendingCount(userId: string): Promise<number> {
    await this.visibility.currentActor(userId);
    const keys = await this.keys(userId);
    const items = await this.cacheList.lrange<StagedNotification>(
      keys.staging,
      0,
      -1,
    );
    let count = 0;
    for (const item of items)
      if (await this.visibility.canReceive(userId, item.context)) count++;
    return count;
  }

  async processDigest(userId: string): Promise<void> {
    const keys = await this.keys(userId);
    const items = await this.cacheList.lrange<StagedNotification>(
      keys.staging,
      0,
      -1,
    );
    // Retain each resource binding; a project-wide digest cannot hide issue permissions.
    const groups = new Map<
      string,
      { context: Record<string, unknown>; count: number }
    >();
    for (const item of items) {
      if (!(await this.visibility.canReceive(userId, item.context))) continue;
      const key = JSON.stringify(item.context);
      const group = groups.get(key);
      if (group) group.count++;
      else groups.set(key, { context: item.context, count: 1 });
    }
    for (const group of groups.values()) {
      await this.router.createMany(
        [userId],
        `Smart Digest: ${group.count} updates available.`,
        { ...group.context, digest: true, count: group.count },
        NotificationType.INFO,
      );
    }
    await this.cacheStore.del(keys.staging);
    await this.cacheStore.del(keys.debounce);
  }
}
