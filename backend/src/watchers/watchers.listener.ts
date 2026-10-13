import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { WatchersService } from './watchers.service';

interface IssueCreatedPayload {
  projectId: string;
  issueId: string;
  actorId: string;
  mentionedUserIds?: string[];
}

interface IssueUpdatedPayload {
  projectId: string;
  issueId: string;
  actorId: string;
  action: string;
  isStatusChange?: boolean;
  mentionedUserIds?: string[];
}

interface IssueDeletedPayload {
  projectId: string;
  issueId: string;
  actorId: string;
}

interface SprintEventPayload {
  sprintId?: string;
  projectId: string;
  issueId?: string;
  action: string;
  actorId: string;
  sprintName?: string;
  isStatusChange?: boolean;
  mentionedUserIds?: string[];
}

interface BoardEventPayload {
  boardId?: string;
  projectId: string;
  issueId?: string;
  action: string;
  actorId: string;
  boardName?: string;
  columnName?: string;
  isStatusChange?: boolean;
  mentionedUserIds?: string[];
}

@Injectable()
export class WatchersListener {
  private readonly logger = new Logger(WatchersListener.name);
  constructor(private watchersService: WatchersService) {}

  @OnEvent('issue.created')
  handleIssueCreated(payload: IssueCreatedPayload): void {
    void this.watchersService
      .notifyWatchersOnEvent(
        payload.projectId,
        payload.issueId,
        'created an issue',
        payload.actorId,
        { mentionedUserIds: payload.mentionedUserIds },
      )
      .catch(() =>
        this.logger.warn('Post-commit watcher notification unavailable'),
      );
  }

  @OnEvent('issue.updated')
  handleIssueUpdated(payload: IssueUpdatedPayload): void {
    void this.watchersService
      .notifyWatchersOnEvent(
        payload.projectId,
        payload.issueId,
        payload.action,
        payload.actorId,
        {
          isStatusChange: payload.isStatusChange,
          mentionedUserIds: payload.mentionedUserIds,
        },
      )
      .catch(() =>
        this.logger.warn('Post-commit watcher notification unavailable'),
      );
  }

  @OnEvent('issue.deleted')
  handleIssueDeleted(payload: IssueDeletedPayload): void {
    void this.watchersService
      .notifyWatchersOnEvent(
        payload.projectId,
        payload.issueId,
        'deleted an issue',
        payload.actorId,
      )
      .catch(() =>
        this.logger.warn('Post-commit watcher notification unavailable'),
      );
  }

  @OnEvent('sprint.event')
  handleSprintEvent(payload: SprintEventPayload): void {
    if (!payload.sprintId) return;
    void this.watchersService
      .notifyWatchersOnEvent(
        payload.projectId,
        payload.issueId ?? null,
        payload.action + (payload.sprintName ? ` (${payload.sprintName})` : ''),
        payload.actorId,
        {
          sprintId: payload.sprintId,
          isStatusChange: payload.isStatusChange,
          mentionedUserIds: payload.mentionedUserIds,
        },
      )
      .catch(() =>
        this.logger.warn('Post-commit watcher notification unavailable'),
      );
  }

  @OnEvent('board.event')
  handleBoardEvent(payload: BoardEventPayload): void {
    if (!payload.boardId) return;
    let actionMsg = payload.action;
    if (payload.boardName) actionMsg += ` (${payload.boardName})`;
    if (payload.columnName) actionMsg += ` [${payload.columnName}]`;
    void this.watchersService
      .notifyWatchersOnEvent(
        payload.projectId,
        payload.issueId ?? null,
        actionMsg,
        payload.actorId,
        {
          boardId: payload.boardId,
          isStatusChange: payload.isStatusChange,
          mentionedUserIds: payload.mentionedUserIds,
        },
      )
      .catch(() =>
        this.logger.warn('Post-commit watcher notification unavailable'),
      );
  }
}
