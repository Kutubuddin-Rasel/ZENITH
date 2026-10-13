import { TargetAuthorizationService } from '../core/auth/authorization/target-authorization.service';
import { TenantRepository, TenantRepositoryFactory } from '../core/tenant';
// src/watchers/watchers.service.ts
import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Watcher } from './entities/watcher.entity';
// REFACTORED: Using direct repositories instead of services
import { Project } from '../projects/entities/project.entity';
import { Issue } from '../issues/entities/issue.entity';
import { PROJECT_MEMBER_QUERY_TOKEN } from 'src/membership/constants/membership.tokens';
import type { IProjectMemberQuery } from 'src/membership/interfaces/membership.interfaces';
import { NotificationsEmitter } from './events/notifications.events';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BatchWatchFailure, BatchWatchResult } from './dto/batch-watch.dto';
import { WatchPreference } from './enums/watch-preference.enum';

/**
 * Strictly-typed metadata accompanying a watcher dispatch. Used by the
 * filtering pipeline to honor each watcher's WatchPreference.
 */
export interface WatcherEventMeta {
  boardId?: string;
  sprintId?: string;
  /** True when the underlying event represents a status transition. */
  isStatusChange?: boolean;
  /** Subset of recipient userIds explicitly @-mentioned in the source event. */
  mentionedUserIds?: string[];
}

@Injectable()
export class WatchersService {
  private readonly watcherRepo: TenantRepository<Watcher>;
  private readonly projectRepo: TenantRepository<Project>;
  private readonly issueRepo: TenantRepository<Issue>;
  constructor(
    @InjectRepository(Watcher)
    watcherRepo: Repository<Watcher>,
    // REFACTORED: Direct repository injection instead of ProjectsService
    @InjectRepository(Project)
    projectRepo: Repository<Project>,
    // REFACTORED: Direct repository injection instead of IssuesService
    @InjectRepository(Issue)
    issueRepo: Repository<Issue>,
    @Inject(PROJECT_MEMBER_QUERY_TOKEN)
    private membersService: IProjectMemberQuery,
    private notifications: NotificationsEmitter,
    // REFACTORED: Using EventEmitter2 instead of NotificationsService
    private eventEmitter: EventEmitter2,
    tenantRepositoryFactory: TenantRepositoryFactory,
    private readonly authorization: TargetAuthorizationService,
  ) {
    this.watcherRepo = tenantRepositoryFactory.create(
      watcherRepo,
      'organizationId',
    );
    this.projectRepo = tenantRepositoryFactory.create(
      projectRepo,
      'organizationId',
    );
    this.issueRepo = tenantRepositoryFactory.create(
      issueRepo,
      'organizationId',
    );
  }

  /** Toggle project watcher: if exists remove, else add */
  async toggleProjectWatcher(
    projectId: string,
    userId: string,
    preference: WatchPreference = WatchPreference.ALL,
  ): Promise<{ watching: boolean; preference?: WatchPreference }> {
    await this.authorization.authorize(
      'watchers:update',
      [{ kind: 'project', id: projectId }],
      userId,
    );

    // ensure membership
    await this.membersService.getUserRole(projectId, userId);
    // find existing
    const existing = await this.watcherRepo.findOneBy({ projectId, userId });
    if (existing) {
      await this.watcherRepo.remove(existing);
      return { watching: false };
    }
    // REFACTORED: Direct repo query instead of projectsService.findOneById
    const project = await this.projectRepo.findOneBy({ id: projectId });
    if (!project) throw new Error('Project not found');
    const w = this.watcherRepo.create({ projectId, userId, preference });
    await this.watcherRepo.save(w);
    return { watching: true, preference };
  }

  /** List watchers for project */
  async listProjectWatchers(
    projectId: string,
    userId: string,
  ): Promise<string[]> {
    await this.authorization.authorize(
      'watchers:view',
      [{ kind: 'project', id: projectId }],
      userId,
    );

    // only project members can view
    await this.membersService.getUserRole(projectId, userId);
    const watchers = await this.watcherRepo.find({
      where: { projectId },
      select: ['userId'],
    });
    return watchers.map((w) => w.userId);
  }

  /** Toggle issue watcher */
  async toggleIssueWatcher(
    projectId: string,
    issueId: string,
    userId: string,
    preference: WatchPreference = WatchPreference.ALL,
  ): Promise<{ watching: boolean; preference?: WatchPreference }> {
    await this.authorization.authorize(
      'watchers:update',
      [
        { kind: 'project', id: projectId },
        { kind: 'issue', id: issueId },
      ],
      userId,
    );

    // REFACTORED: Direct repo query instead of issuesService.findOne
    const issue = await this.issueRepo.findOne({
      where: { id: issueId, projectId },
    });
    if (!issue) throw new Error('Issue not found');
    await this.membersService.getUserRole(projectId, userId);

    const existing = await this.watcherRepo.findOneBy({ issueId, userId });
    if (existing) {
      await this.watcherRepo.remove(existing);
      return { watching: false };
    }
    const w = this.watcherRepo.create({ issueId, userId, preference });
    await this.watcherRepo.save(w);
    return { watching: true, preference };
  }

  /** List watchers for issue */
  async listIssueWatchers(
    projectId: string,
    issueId: string,
    userId: string,
  ): Promise<string[]> {
    await this.authorization.authorize(
      'watchers:view',
      [
        { kind: 'project', id: projectId },
        { kind: 'issue', id: issueId },
      ],
      userId,
    );

    // REFACTORED: Direct repo query instead of issuesService.findOne
    const issue = await this.issueRepo.findOne({
      where: { id: issueId, projectId },
    });
    if (!issue) throw new Error('Issue not found');
    await this.membersService.getUserRole(projectId, userId);

    const watchers = await this.watcherRepo.find({
      where: { issueId },
      select: ['userId'],
    });
    return watchers.map((w) => w.userId);
  }

  /**
   * Batch-toggle issue watchers for the caller within a single project.
   * Each issue is processed independently; a failure on one entry does not
   * abort the batch. Returns aggregate counts plus the per-issue failure list.
   */
  async batchToggleIssueWatchers(
    projectId: string,
    userId: string,
    issueIds: string[],
    preference: WatchPreference = WatchPreference.ALL,
  ): Promise<BatchWatchResult> {
    await this.authorization.authorize(
      'watchers:update',
      [
        { kind: 'project', id: projectId },
        ...issueIds.map((id) => ({ kind: 'issue' as const, id })),
      ],
      userId,
    );

    // Membership check once for the whole batch (fail-fast if not a member).
    await this.membersService.getUserRole(projectId, userId);

    const failures: BatchWatchFailure[] = [];
    let success = 0;

    // De-duplicate to avoid double-toggling the same issue within one request.
    const uniqueIds = Array.from(new Set(issueIds));

    for (const issueId of uniqueIds) {
      try {
        const issue = await this.issueRepo.findOne({
          where: { id: issueId, projectId },
        });
        if (!issue) {
          failures.push({ issueId, reason: 'Issue not found' });
          continue;
        }

        const existing = await this.watcherRepo.findOneBy({ issueId, userId });
        if (existing) {
          await this.watcherRepo.remove(existing);
        } else {
          await this.watcherRepo.save(
            this.watcherRepo.create({ issueId, userId, preference }),
          );
        }
        success += 1;
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Unknown error';
        failures.push({ issueId, reason });
      }
    }

    return { success, failed: failures.length, failures };
  }

  /**
   * Apply a watcher's WatchPreference against the event metadata.
   * Returns true when the notification should be delivered.
   */
  private shouldDeliver(
    preference: WatchPreference,
    userId: string,
    meta: WatcherEventMeta,
  ): boolean {
    switch (preference) {
      case WatchPreference.ALL:
        return true;
      case WatchPreference.MENTIONS_ONLY:
        return meta.mentionedUserIds?.includes(userId) === true;
      case WatchPreference.STATUS_CHANGES:
        return meta.isStatusChange === true;
    }
  }

  /**
   * Resolve the effective preference for a user with potentially overlapping
   * project + issue subscriptions. The most permissive level wins
   * (ALL > MENTIONS_ONLY > STATUS_CHANGES) so the user receives every event
   * any of their subscriptions would individually permit.
   */
  private resolveEffectivePreference(
    preferences: WatchPreference[],
  ): WatchPreference {
    if (preferences.includes(WatchPreference.ALL)) return WatchPreference.ALL;
    if (preferences.includes(WatchPreference.MENTIONS_ONLY)) {
      return WatchPreference.MENTIONS_ONLY;
    }
    return WatchPreference.STATUS_CHANGES;
  }

  /** Emit notification to watchers (to be called by other services) */
  async notifyWatchersOnEvent(
    projectId: string,
    issueId: string | null,
    action: string,
    actorId: string,
    meta: WatcherEventMeta = {},
  ): Promise<void> {
    const targets = [
      { kind: 'project' as const, id: projectId },
      ...(issueId ? [{ kind: 'issue' as const, id: issueId }] : []),
      ...(meta.boardId ? [{ kind: 'board' as const, id: meta.boardId }] : []),
      ...(meta.sprintId
        ? [{ kind: 'sprint' as const, id: meta.sprintId }]
        : []),
    ];
    const permissions = [
      'projects:view',
      ...(issueId ? ['issues:view'] : []),
      ...(meta.boardId ? ['boards:view'] : []),
      ...(meta.sprintId ? ['sprints:view'] : []),
    ];
    for (const permission of permissions)
      await this.authorization.authorize(permission, targets, actorId);
    const [projWatchers, issueWatchers] = await Promise.all([
      this.watcherRepo.find({
        where: { projectId },
        select: ['userId', 'preference'],
      }),
      issueId
        ? this.watcherRepo.find({
            where: { issueId },
            select: ['userId', 'preference'],
          })
        : Promise.resolve([]),
    ]);

    // Aggregate every preference observed per user across both subscriptions.
    const prefsByUser = new Map<string, WatchPreference[]>();
    const collect = (rows: Watcher[]): void => {
      for (const w of rows) {
        if (w.userId === actorId) continue;
        const list = prefsByUser.get(w.userId);
        if (list) list.push(w.preference);
        else prefsByUser.set(w.userId, [w.preference]);
      }
    };
    collect(projWatchers);
    collect(issueWatchers);

    if (prefsByUser.size === 0) return;

    // Filtering pipeline: honor each watcher's effective preference.
    const recipients: string[] = [];
    for (const [userId, prefs] of prefsByUser) {
      const effective = this.resolveEffectivePreference(prefs);
      if (this.shouldDeliver(effective, userId, meta)) {
        try {
          for (const permission of permissions)
            await this.authorization.authorizeRecipient(
              permission,
              targets,
              userId,
            );
          if (
            await this.authorization.hasCurrentWatchSubscription(
              userId,
              projectId,
              issueId ?? undefined,
            )
          )
            recipients.push(userId);
        } catch (error) {
          if (!(error instanceof ForbiddenException)) throw error;
        }
      }
    }

    if (recipients.length === 0) return;

    const message =
      `User ${actorId} ${action}` + (issueId ? ` on issue ${issueId}` : '');
    const context = {
      projectId,
      ...(issueId && { issueId }),
      ...(meta.boardId && { boardId: meta.boardId }),
      ...(meta.sprintId && { sprintId: meta.sprintId }),
      watcher: true,
    };

    // 1) Emit live in-app event
    this.notifications.emitNotification({
      userIds: recipients,
      message,
      context,
    });

    // 2) REFACTORED: Emit event for NotificationsModule to handle persistence
    this.eventEmitter.emit('watcher.notification', {
      userIds: recipients,
      message,
      context,
      type: 'INFO',
    });
  }
}
