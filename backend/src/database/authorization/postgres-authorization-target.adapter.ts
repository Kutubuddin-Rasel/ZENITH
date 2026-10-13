import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { validate as isUuid } from 'uuid';
import {
  AuthorizationTargetReader,
  type AuthorizationTarget,
  type AuthorizationTargetKind,
  type CurrentAuthorizationActor,
  type CurrentProjectAuthority,
  type CurrentInvitationAuthority,
  type ResolvedAuthorizationTarget,
} from '../../core/auth/authorization/authorization-target';

// SQL identifiers come only from this closed schema mapping, never request data.
const DIRECT_TABLES = {
  issue: 'issues',
  workflow: 'workflows',
  rule: 'automation_rules',
  board: 'boards',
  status: 'workflow_statuses',
  sprint: 'sprints',
  release: 'releases',
  label: 'labels',
  component: 'components',
  definition: 'custom_field_definitions',
  invite: 'invites',
  webhook: 'webhooks',
  'deployment-webhook': 'deployment_webhooks',
  document: 'documents',
} as const;

const REVISION_PARENTS: Readonly<Record<string, AuthorizationTargetKind>> = {
  Project: 'project',
  Issue: 'issue',
  Sprint: 'sprint',
  Board: 'board',
  Release: 'release',
  Label: 'label',
  Component: 'component',
};

@Injectable()
export class PostgresAuthorizationTargetAdapter extends AuthorizationTargetReader {
  constructor(private readonly database: DataSource) {
    super();
  }

  async actor(
    id: string,
    organizationId: string,
  ): Promise<CurrentAuthorizationActor | null> {
    const rows: CurrentAuthorizationActor[] = await this.database.query(
      'SELECT id, "organizationId", "isSuperAdmin" FROM users WHERE id=$1 AND "organizationId"=$2 AND "isActive"=true',
      [id, organizationId],
    );
    return rows[0] ?? null;
  }

  async projectIdsForActor(
    userId: string,
    organizationId: string,
  ): Promise<string[]> {
    const rows: Array<{ id: string }> = await this.database.query(
      `SELECT p.id FROM projects p JOIN project_members pm ON pm."projectId"=p.id
       WHERE pm."userId"=$1 AND p."organizationId"=$2 AND p."deletedAt" IS NULL ORDER BY p.id`,
      [userId, organizationId],
    );
    return rows.map((row) => row.id);
  }

  async isWatching(
    userId: string,
    projectId: string,
    issueId?: string,
  ): Promise<boolean> {
    const rows: Array<{ watching: boolean }> = await this.database.query(
      `SELECT EXISTS(SELECT 1 FROM watchers WHERE "userId"=$1 AND
        (("projectId"=$2 AND "issueId" IS NULL) OR "issueId"=$3)) AS watching`,
      [userId, projectId, issueId ?? null],
    );
    return rows[0]?.watching === true;
  }

  async membership(
    projectId: string,
    userId: string,
    organizationId: string,
  ): Promise<CurrentProjectAuthority | null> {
    const rows: CurrentProjectAuthority[] = await this.database.query(
      `
      SELECT pm."roleId", COALESCE(r."legacyEnumValue", '') AS "roleName" FROM project_members pm
      JOIN projects p ON p.id=pm."projectId"
      JOIN users u ON u.id=pm."userId"
      JOIN roles r ON r.id=pm."roleId"
      WHERE p.id=$1 AND u.id=$2 AND p."organizationId"=$3
        AND u."organizationId"=$3 AND u."isActive"=true AND p."deletedAt" IS NULL
        AND (r."organizationId"=$3 OR (r."organizationId" IS NULL AND r."isSystemRole"=true))`,
      [projectId, userId, organizationId],
    );
    return rows[0] ?? null;
  }

  async invitation(
    id: string,
    organizationId: string,
  ): Promise<CurrentInvitationAuthority | null> {
    const rows: CurrentInvitationAuthority[] = await this.database.query(
      `
      SELECT i."projectId", i."inviteeId", i."inviterId", i.role, i.status, i."expiresAt"
      FROM invites i JOIN projects p ON p.id=i."projectId"::uuid
      WHERE i.id=$1 AND p."organizationId"=$2 AND p."deletedAt" IS NULL`,
      [id, organizationId],
    );
    return rows[0] ?? null;
  }

  resolve(
    target: AuthorizationTarget,
    organizationId: string,
  ): Promise<ResolvedAuthorizationTarget | null> {
    return this.read(target, organizationId, new Set());
  }

  private async read(
    target: AuthorizationTarget,
    organizationId: string,
    visited: Set<string>,
  ): Promise<ResolvedAuthorizationTarget | null> {
    const key = `${target.kind}:${target.id}`;
    if (!isUuid(target.id) || visited.has(key) || visited.size > 8) return null;
    const next = new Set(visited).add(key);
    if (target.kind === 'project') {
      const rows: Array<{ id: string }> = await this.database.query(
        'SELECT id FROM projects WHERE id=$1 AND "organizationId"=$2 AND "deletedAt" IS NULL',
        [target.id, organizationId],
      );
      return rows[0] ? { projectId: rows[0].id, parents: [] } : null;
    }
    if (target.kind === 'template') {
      const rows: Array<{ ownerId: string; isPublic: boolean }> =
        await this.database.query(
          'SELECT "createdBy" AS "ownerId", "isPublic" FROM workflow_templates WHERE id=$1 AND "organizationId"=$2',
          [target.id, organizationId],
        );
      return rows[0] ? { projectId: null, parents: [], ...rows[0] } : null;
    }
    if (target.kind === 'revision-parent') {
      const kind = REVISION_PARENTS[target.entityType ?? ''];
      return kind
        ? this.parents([{ kind, id: target.id }], organizationId, next)
        : null;
    }
    if (Object.prototype.hasOwnProperty.call(DIRECT_TABLES, target.kind)) {
      const kind = target.kind as keyof typeof DIRECT_TABLES;
      const table = DIRECT_TABLES[kind];
      const ownOrganization = ['workflow', 'rule', 'definition'].includes(kind)
        ? ' AND t."organizationId"=p."organizationId"'
        : '';
      const rows: Array<{ projectId: string }> = await this.database.query(
        `
        SELECT t."projectId" FROM "${table}" t JOIN projects p ON p.id=t."projectId"::uuid
        WHERE t.id=$1 AND p."organizationId"=$2 AND p."deletedAt" IS NULL${ownOrganization}${kind === 'issue' && target.requireActive ? ' AND t."isArchived"=false' : ''}`,
        [target.id, organizationId],
      );
      return rows[0]
        ? {
            projectId: rows[0].projectId,
            parents: [{ kind: 'project', id: rows[0].projectId }],
          }
        : null;
    }
    const statements: Partial<Record<AuthorizationTargetKind, string>> = {
      transition:
        'SELECT "projectId", "fromStatusId", "toStatusId" FROM workflow_transitions WHERE id=$1',
      execution: 'SELECT "workflowId" FROM workflow_executions WHERE id=$1',
      column: 'SELECT "boardId", "statusId" FROM board_columns WHERE id=$1',
      comment: 'SELECT "issueId" FROM comments WHERE id=$1',
      suggestion: 'SELECT "issueId" FROM ai_suggestions WHERE id=$1',
      'document-segment':
        'SELECT "documentId" FROM document_segments WHERE id=$1',
      worklog: 'SELECT "issueId", "projectId" FROM work_logs WHERE id=$1',
      'release-attachment':
        'SELECT "releaseId" FROM release_attachments WHERE id=$1',
      'issue-link':
        'SELECT "sourceIssueId", "targetIssueId" FROM issue_links WHERE id=$1',
      attachment:
        'SELECT "projectId", "issueId", "releaseId", "epicId", "sprintId", "commentId" FROM attachments WHERE id=$1',
      revision: 'SELECT "entityId", "entityType" FROM revisions WHERE id=$1',
    };
    const sql = statements[target.kind];
    if (!sql) return null;
    const rows: Array<Record<string, string | null>> =
      await this.database.query(sql, [target.id]);
    const row = rows[0];
    if (!row) return null;
    if (target.kind === 'revision') {
      const kind = REVISION_PARENTS[row.entityType ?? ''];
      if (!kind || !row.entityId) return null;
      const resolved = await this.parents(
        [{ kind, id: row.entityId }],
        organizationId,
        next,
      );
      return resolved
        ? {
            ...resolved,
            parents: [
              ...resolved.parents,
              {
                kind: 'revision-parent',
                id: row.entityId,
                entityType: row.entityType ?? undefined,
              },
            ],
          }
        : null;
    }
    const columns: Readonly<Record<string, AuthorizationTargetKind>> = {
      projectId: 'project',
      issueId: 'issue',
      sourceIssueId: 'issue',
      targetIssueId: 'issue',
      workflowId: 'workflow',
      boardId: 'board',
      statusId: 'status',
      fromStatusId: 'status',
      toStatusId: 'status',
      releaseId: 'release',
      epicId: 'issue',
      sprintId: 'sprint',
      commentId: 'comment',
      documentId: 'document',
    };
    const parents: AuthorizationTarget[] = [];
    for (const [column, id] of Object.entries(row)) {
      if (id && columns[column]) parents.push({ kind: columns[column], id });
    }
    return this.parents(parents, organizationId, next);
  }

  private async parents(
    parents: readonly AuthorizationTarget[],
    organizationId: string,
    visited: Set<string>,
  ): Promise<ResolvedAuthorizationTarget | null> {
    if (parents.length === 0) return null;
    const ancestry: AuthorizationTarget[] = [...parents];
    let projectId: string | null = null;
    for (const parent of parents) {
      const resolved = await this.read(parent, organizationId, visited);
      if (
        !resolved?.projectId ||
        (projectId !== null && resolved.projectId !== projectId)
      )
        return null;
      projectId = resolved.projectId;
      ancestry.push(...resolved.parents);
    }
    return { projectId, parents: ancestry };
  }
}
