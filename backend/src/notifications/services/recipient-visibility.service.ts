import { ForbiddenException, Injectable } from '@nestjs/common';
import { TargetAuthorizationService } from '../../core/auth/authorization/target-authorization.service';
import {
  AuthorizationTarget,
  AuthorizationTargetKind,
} from '../../core/auth/authorization/authorization-target';

const RESOURCES: ReadonlyArray<
  readonly [string, AuthorizationTargetKind, string]
> = [
  ['issueId', 'issue', 'issues:view'],
  ['boardId', 'board', 'boards:view'],
  ['columnId', 'column', 'boards:view'],
  ['sprintId', 'sprint', 'sprints:view'],
  ['releaseId', 'release', 'releases:view'],
  ['documentId', 'document', 'projects:view'],
  ['segmentId', 'document-segment', 'projects:view'],
  ['inviteId', 'invite', 'projects:view'],
];

@Injectable()
export class RecipientVisibilityService {
  constructor(private readonly authorization: TargetAuthorizationService) {}

  currentActor(userId?: string) {
    return this.authorization.currentActor(userId);
  }

  private targets(
    context: unknown,
  ): Array<{ permission: string; refs: AuthorizationTarget[] }> {
    if (!context || typeof context !== 'object' || Array.isArray(context))
      throw new ForbiddenException('Bound notification resource is required');
    const value = context as Record<string, unknown>;
    if (typeof value.projectId !== 'string')
      throw new ForbiddenException('Bound notification project is required');
    const project: AuthorizationTarget = {
      kind: 'project',
      id: value.projectId,
    };
    const refs: AuthorizationTarget[] = [project];
    const permissions = new Set(['projects:view']);
    for (const [field, kind, permission] of RESOURCES) {
      if (value[field] === undefined) continue;
      if (typeof value[field] !== 'string')
        throw new ForbiddenException('Invalid notification resource');
      refs.push({ kind, id: value[field] });
      permissions.add(permission);
    }
    if (value.watcher !== undefined && typeof value.watcher !== 'boolean')
      throw new ForbiddenException('Invalid watcher audience');
    return [...permissions].map((permission) => ({ permission, refs }));
  }

  async assertSender(context: unknown, userId?: string): Promise<void> {
    for (const { permission, refs } of this.targets(context))
      await this.authorization.authorize(permission, refs, userId);
  }

  async canReceive(userId: string, context: unknown): Promise<boolean> {
    try {
      for (const { permission, refs } of this.targets(context))
        await this.authorization.authorizeRecipient(permission, refs, userId);
      const value = context as Record<string, unknown>;
      if (
        value.watcher === true &&
        !(await this.authorization.hasCurrentWatchSubscription(
          userId,
          value.projectId as string,
          value.issueId as string | undefined,
        ))
      )
        return false;
      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) return false;
      throw error;
    }
  }
}
