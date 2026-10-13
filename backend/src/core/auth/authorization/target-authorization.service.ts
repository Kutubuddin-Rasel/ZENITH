import {
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { validate as isUuid } from 'uuid';
import {
  TENANT_CONTEXT_READER_TOKEN,
  type ITenantContextReader,
} from '../../tenant';
import {
  RBAC_PERMISSION_POLICY_TOKEN,
  type IPermissionPolicyService,
} from '../../../rbac';
import {
  AuthorizationTargetReader,
  type AuthorizationTarget,
  type CurrentAuthorizationActor,
  type CurrentProjectAuthority,
  type ResolvedAuthorizationTarget,
} from './authorization-target';

@Injectable()
export class TargetAuthorizationService {
  constructor(
    private readonly targets: AuthorizationTargetReader,
    @Inject(TENANT_CONTEXT_READER_TOKEN)
    private readonly tenant: ITenantContextReader,
    @Inject(RBAC_PERMISSION_POLICY_TOKEN)
    private readonly policy: IPermissionPolicyService,
  ) {}

  async currentActor(
    suppliedUserId?: string,
  ): Promise<CurrentAuthorizationActor> {
    const actorId = this.tenant.getActorId?.();
    const organizationId = this.tenant.getTenantId();
    if (
      !actorId ||
      !organizationId ||
      this.tenant.isBypassEnabled() ||
      !isUuid(actorId) ||
      !isUuid(organizationId) ||
      (suppliedUserId !== undefined && suppliedUserId !== actorId)
    ) {
      throw new ForbiddenException('Current actor authority is required');
    }
    const actor = await this.lookup(() =>
      this.targets.actor(actorId, organizationId),
    );
    if (!actor)
      throw new ForbiddenException('Current actor authority is required');
    return actor;
  }

  async authorize(
    permission: string,
    references: readonly AuthorizationTarget[],
    suppliedUserId?: string,
  ): Promise<{
    projectId: string;
    actor: CurrentAuthorizationActor;
    membership: CurrentProjectAuthority;
  }> {
    const actor = await this.currentActor(suppliedUserId);
    return this.authorizeActor(permission, references, actor);
  }

  async authorizedProjects(
    permission: string,
    suppliedUserId?: string,
  ): Promise<string[]> {
    const actor = await this.currentActor(suppliedUserId);
    const ids = await this.lookup(() =>
      this.targets.projectIdsForActor(actor.id, actor.organizationId),
    );
    const allowed: string[] = [];
    for (const id of ids) {
      try {
        await this.authorizeActor(permission, [{ kind: 'project', id }], actor);
        allowed.push(id);
      } catch (error) {
        if (!(error instanceof ForbiddenException)) throw error;
      }
    }
    return allowed.sort();
  }

  async authorizeRecipient(
    permission: string,
    references: readonly AuthorizationTarget[],
    recipientId: string,
  ): Promise<void> {
    const requester = await this.currentActor();
    if (!isUuid(recipientId))
      throw new ForbiddenException('Current recipient is required');
    const recipient = await this.lookup(() =>
      this.targets.actor(recipientId, requester.organizationId),
    );
    if (!recipient)
      throw new ForbiddenException('Current recipient is required');
    await this.authorizeActor(permission, references, recipient);
  }

  async hasCurrentWatchSubscription(
    userId: string,
    projectId: string,
    issueId?: string,
  ): Promise<boolean> {
    await this.currentActor();
    return this.lookup(() =>
      this.targets.isWatching(userId, projectId, issueId),
    );
  }

  private async authorizeActor(
    permission: string,
    references: readonly AuthorizationTarget[],
    actor: CurrentAuthorizationActor,
  ): Promise<{
    projectId: string;
    actor: CurrentAuthorizationActor;
    membership: CurrentProjectAuthority;
  }> {
    const resolved = await this.resolveAll(references, actor.organizationId);
    const projectIds = new Set(resolved.map((row) => row.projectId));
    if (projectIds.size !== 1 || projectIds.has(null)) {
      throw new ForbiddenException('Targets do not belong to the same project');
    }
    const projectId = resolved[0].projectId!;
    const membership = await this.lookup(() =>
      this.targets.membership(projectId, actor.id, actor.organizationId),
    );
    if (
      !membership ||
      !(
        await this.lookup(() =>
          this.policy.resolveRolePermissions(membership.roleId),
        )
      ).includes(permission)
    ) {
      throw new ForbiddenException('Insufficient project permissions');
    }
    return { projectId, actor, membership };
  }

  async requireProjectRole(
    references: readonly AuthorizationTarget[],
    roles: readonly string[],
  ): Promise<void> {
    const actor = await this.currentActor();
    const resolved = await this.resolveAll(references, actor.organizationId);
    const projectIds = new Set(resolved.map((row) => row.projectId));
    if (projectIds.size !== 1 || projectIds.has(null))
      throw new ForbiddenException('Project target is required');
    const membership = await this.lookup(() =>
      this.targets.membership(
        resolved[0].projectId!,
        actor.id,
        actor.organizationId,
      ),
    );
    if (!membership || !roles.includes(membership.roleName))
      throw new ForbiddenException('Insufficient project role');
    // The current role must still exist and its permission store must be available.
    await this.lookup(() =>
      this.policy.resolveRolePermissions(membership.roleId),
    );
  }

  async authorizeTemplate(
    id: string,
    write: boolean,
    suppliedUserId?: string,
  ): Promise<void> {
    const actor = await this.currentActor(suppliedUserId);
    const [template] = await this.resolveAll(
      [{ kind: 'template', id }],
      actor.organizationId,
    );
    if (template.ownerId !== actor.id && (write || !template.isPublic)) {
      throw new ForbiddenException('Insufficient template authority');
    }
  }

  async assertTenantUser(id: string): Promise<void> {
    const actor = await this.currentActor();
    if (
      !isUuid(id) ||
      !(await this.lookup(() => this.targets.actor(id, actor.organizationId)))
    ) {
      throw new ForbiddenException(
        'Current same-organization user is required',
      );
    }
  }

  async authorizeActionContext(
    permission: string,
    target: AuthorizationTarget,
    context: Record<string, unknown>,
  ): Promise<{ projectId: string; actor: CurrentAuthorizationActor }> {
    const references: AuthorizationTarget[] = [target];
    for (const [key, kind] of [
      ['projectId', 'project'],
      ['issueId', 'issue'],
      ['sprintId', 'sprint'],
    ] as const) {
      if (context[key] !== undefined && context[key] !== null) {
        if (typeof context[key] !== 'string')
          throw new ForbiddenException('Invalid action target');
        references.push({ kind, id: context[key] });
      }
    }
    if (context.userId !== undefined && typeof context.userId !== 'string')
      throw new ForbiddenException('Invalid action actor');
    return this.authorize(permission, references, context.userId);
  }

  async authorizeInvitationMembership(
    inviteId: string,
    projectId: string,
    userId: string,
    role: string,
  ): Promise<CurrentProjectAuthority> {
    const actor = await this.currentActor(userId);
    if (!isUuid(inviteId))
      throw new ForbiddenException('Persisted invitation is required');
    const invite = await this.lookup(() =>
      this.targets.invitation(inviteId, actor.organizationId),
    );
    if (
      !invite ||
      invite.inviteeId !== actor.id ||
      invite.projectId !== projectId ||
      invite.role !== role ||
      invite.status !== 'Pending' ||
      (invite.expiresAt && invite.expiresAt.getTime() <= Date.now())
    ) {
      throw new ForbiddenException(
        'Invitation does not authorize this membership',
      );
    }
    const inviter = await this.lookup(() =>
      this.targets.actor(invite.inviterId, actor.organizationId),
    );
    const membership =
      inviter &&
      (await this.lookup(() =>
        this.targets.membership(projectId, inviter.id, actor.organizationId),
      ));
    if (
      !membership ||
      !(
        await this.lookup(() =>
          this.policy.resolveRolePermissions(membership.roleId),
        )
      ).includes('members:add')
    ) {
      throw new ForbiddenException(
        'Invitation issuer no longer has membership authority',
      );
    }
    return membership;
  }

  private async resolveAll(
    references: readonly AuthorizationTarget[],
    organizationId: string,
  ): Promise<ResolvedAuthorizationTarget[]> {
    if (references.length === 0)
      throw new ForbiddenException('Persisted target is required');
    const resolved: ResolvedAuthorizationTarget[] = [];
    for (const target of references) {
      if (!isUuid(target.id)) throw new ForbiddenException('Invalid target');
      const row = await this.lookup(() =>
        this.targets.resolve(target, organizationId),
      );
      if (!row) throw new ForbiddenException('Target is unavailable');
      for (const parent of row.parents) {
        const claims = references.filter((ref) => ref.kind === parent.kind);
        if (
          claims.length > 0 &&
          !claims.some(
            (ref) =>
              ref.id.toLowerCase() === parent.id.toLowerCase() &&
              (!parent.entityType || ref.entityType === parent.entityType),
          )
        ) {
          throw new ForbiddenException('Conflicting target parent');
        }
      }
      resolved.push(row);
    }
    return resolved;
  }

  private async lookup<T>(read: () => Promise<T>): Promise<T> {
    try {
      return await read();
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      throw new ServiceUnavailableException('Target authority is unavailable');
    }
  }
}
