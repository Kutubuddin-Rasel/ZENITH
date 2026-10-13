import {
  Inject,
  Injectable,
  NotImplementedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  Notification,
  NotificationStatus,
} from '../entities/notification.entity';
import {
  CursorPaginatedResult,
  INotificationInbox,
  INotificationRepository,
  NotificationView,
} from '../interfaces/notifications.interfaces';
import { NOTIFICATION_REPOSITORY_TOKEN } from '../constants/notifications.tokens';
import { encodeCursor } from '../dto/cursor-pagination.dto';
import { toNotificationView } from './notification-view.mapper';
import { RecipientVisibilityService } from './recipient-visibility.service';

@Injectable()
export class NotificationQueryService implements INotificationInbox {
  constructor(
    @Inject(NOTIFICATION_REPOSITORY_TOKEN)
    private readonly repo: INotificationRepository,
    private readonly visibility: RecipientVisibilityService,
  ) {}

  private async visible(
    userId: string,
    rows: Notification[],
  ): Promise<Notification[]> {
    const allowed: Notification[] = [];
    for (const row of rows) {
      if (
        row.userId === userId &&
        (await this.visibility.canReceive(userId, row.context))
      )
        allowed.push(row);
    }
    return allowed;
  }

  async listForUser(
    userId: string,
    status = NotificationStatus.UNREAD,
    organizationId?: string,
  ): Promise<NotificationView[]> {
    await this.visibility.currentActor(userId);
    const rows = await this.repo.findForUser(userId, status, organizationId);
    return (await this.visible(userId, rows)).map(toNotificationView);
  }

  async listForUserWithCursor(
    userId: string,
    status = NotificationStatus.UNREAD,
    cursor?: string,
    limit = 20,
    organizationId?: string,
  ): Promise<CursorPaginatedResult<NotificationView>> {
    await this.visibility.currentActor(userId);
    const size = Math.min(Math.max(limit, 1), 50);
    const visible: Notification[] = [];
    let seek = cursor;
    do {
      const page = await this.repo.findFeedKeyset(
        userId,
        status,
        seek,
        50,
        organizationId,
      );
      visible.push(...(await this.visible(userId, page.data)));
      if (!page.nextCursor) break;
      if (page.nextCursor === seek)
        throw new ServiceUnavailableException(
          'Notification cursor did not advance',
        );
      seek = page.nextCursor;
    } while (visible.length <= size);
    const current = await this.visible(userId, visible);
    const rows = current.slice(0, size);
    const last = rows.at(-1);
    return {
      data: rows.map(toNotificationView),
      nextCursor:
        current.length > size && last
          ? encodeCursor(last.createdAt, last.id)
          : null,
    };
  }

  async listAllForUser(userId: string): Promise<NotificationView[]> {
    await this.visibility.currentActor(userId);
    return (
      await this.visible(userId, await this.repo.findAllForUser(userId))
    ).map(toNotificationView);
  }

  async findOne(id: string): Promise<NotificationView | null> {
    const actor = await this.visibility.currentActor();
    const row = await this.repo.findOneForUser(actor.id, id);
    return row && (await this.visibility.canReceive(actor.id, row.context))
      ? toNotificationView(row)
      : null;
  }

  async getDueSnoozedNotifications(): Promise<NotificationView[]> {
    return Promise.reject(
      new NotImplementedException(
        'NOTIFICATION_DISPATCH_UNAVAILABLE: Background authority is not approved',
      ),
    );
  }
}
