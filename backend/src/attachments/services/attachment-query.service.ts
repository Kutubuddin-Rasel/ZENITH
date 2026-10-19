import { TargetAuthorizationService } from '../../core/auth/authorization/target-authorization.service';
// src/attachments/services/attachment-query.service.ts
//
// Attachment Query Service — CQRS Read Side (IAttachmentQuery)
// -----------------------------------------------------------
// Read-only. Resolves the per-target parent guard through the registry, queries
// through the repository port, and never touches `fs` / TypeORM directly.
// `findForDownload` performs the membership check ITSELF — closing the legacy
// `controller → svc['membersService']` private-field reach where the result was
// fetched but ignored (an unenforced authorization bug).
import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ATTACHMENT_REPOSITORY_TOKEN } from '../constants/attachments.tokens';
import { PROJECT_MEMBER_QUERY_TOKEN } from '../../membership/constants/membership.tokens';
import type { IProjectMemberQuery } from '../../membership/interfaces/membership.interfaces';
import { ProjectRole } from '../../membership/enums/project-role.enum';
import {
  AttachmentContext,
  AttachmentHistoryView,
  AttachmentView,
  IAttachmentQuery,
  IAttachmentRepository,
} from '../interfaces/attachments.interfaces';
import { AttachmentTargetRegistry } from './attachment-target.registry';

@Injectable()
export class AttachmentQueryService implements IAttachmentQuery {
  constructor(
    private readonly registry: AttachmentTargetRegistry,
    @Inject(ATTACHMENT_REPOSITORY_TOKEN)
    private readonly repo: IAttachmentRepository,
    @Inject(PROJECT_MEMBER_QUERY_TOKEN)
    private readonly memberQuery: IProjectMemberQuery,
    private readonly authorization: TargetAuthorizationService,
  ) {}

  async listForTarget(
    ctx: AttachmentContext,
  ): Promise<readonly AttachmentView[]> {
    ctx = Object.freeze({ ...ctx });
    await this.authorization.authorize(
      'attachments:view',
      this.registry.authorizationTargets(ctx),
      ctx.userId,
    );

    const spec = this.registry.resolve(ctx.target);
    await spec.assertParent(ctx);
    const rows = await this.repo.findByTarget(
      spec.column,
      this.targetValue(ctx),
      true,
    );
    await this.authorization.authorize(
      'attachments:view',
      [
        ...this.registry.authorizationTargets(ctx),
        ...rows.map((row) => ({ kind: 'attachment' as const, id: row.id })),
      ],
      ctx.userId,
    );
    return rows;
  }

  async getHistory(
    projectId: string,
    userId: string,
  ): Promise<readonly AttachmentHistoryView[]> {
    await this.authorization.authorize(
      'attachments:view',
      [{ kind: 'project', id: projectId }],
      userId,
    );

    // Audit trail is privileged: ProjectLead / Super-Admin only (legacy parity).
    const role = await this.memberQuery.getUserRole(projectId, userId);
    if (role !== ProjectRole.PROJECT_LEAD) {
      throw new ForbiddenException(
        'Only ProjectLead and Super-Admin can view attachment history',
      );
    }
    const rows = await this.repo.listHistory(projectId);
    await this.authorization.authorize(
      'attachments:view',
      [{ kind: 'project', id: projectId }],
      userId,
    );
    if (
      (await this.memberQuery.getUserRole(projectId, userId)) !==
      ProjectRole.PROJECT_LEAD
    )
      throw new ForbiddenException('Attachment history unavailable');
    return rows;
  }

  async findForDownload(
    ctx: AttachmentContext,
    attachmentId: string,
  ): Promise<AttachmentView> {
    ctx = Object.freeze({ ...ctx });
    await this.authorization.authorize(
      'attachments:view',
      [
        ...this.registry.authorizationTargets(ctx),
        { kind: 'attachment', id: attachmentId },
      ],
      ctx.userId,
    );

    // SECURITY: enforce membership here (the legacy handler fetched the role and
    // discarded it — downloads were effectively unauthenticated against tenancy).
    const role = await this.memberQuery.getUserRole(ctx.projectId, ctx.userId);
    if (!role) {
      throw new ForbiddenException('Not a project member');
    }
    const spec = this.registry.resolve(ctx.target);
    const attachment = await this.repo.findOneByTarget(
      spec.column,
      this.targetValue(ctx),
      attachmentId,
    );
    if (!attachment) {
      throw new NotFoundException('Attachment not found');
    }
    await this.authorization.authorize(
      'attachments:view',
      [
        ...this.registry.authorizationTargets(ctx),
        { kind: 'attachment', id: attachmentId },
      ],
      ctx.userId,
    );
    return attachment;
  }

  /** Parent FK value: the nested parent id, or the project id for project-level files. */
  private targetValue(ctx: AttachmentContext): string {
    return ctx.target === 'project'
      ? ctx.projectId
      : (ctx.parentId ?? ctx.projectId);
  }
}
