import {
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { createApplication, withTenantScope } from '../harness/application';
import { closeSetupDatabase } from '../harness/setup-database';
import { targetFixture } from '../harness/target-authorization.fixture';
import { TargetAuthorizationService } from '../../src/core/auth/authorization/target-authorization.service';
import type {
  AuthorizationTarget,
  AuthorizationTargetKind,
} from '../../src/core/auth/authorization/authorization-target';
import {
  CACHE_CLIENT_TOKEN,
  CACHE_STORE_TOKEN,
  SECURITY_STORE_TOKEN,
} from '../../src/cache/constants/cache.tokens';
import type {
  ISecurityStore,
  ICacheStore,
} from '../../src/cache/interfaces/cache.interfaces';
import { buildCacheKey } from '../../src/cache/utils/cache-key.util';
import {
  CYCLE_TIME_QUERY_TOKEN,
  SPRINT_RISK_QUERY_TOKEN,
  STALLED_ISSUES_QUERY_TOKEN,
  HISTORICAL_METRICS_QUERY_TOKEN,
  type ICycleTimeQuery,
  type ISprintRiskQuery,
  type IStalledIssuesQuery,
  type IHistoricalMetricsQuery,
  MetricType,
} from '../../src/analytics';
import { SuggestionsService } from '../../src/ai/services/suggestions.service';
import { PredictionAnalyticsService } from '../../src/ai/services/prediction-analytics.service';
import { IssuePriority } from '../../src/issues/entities/issue.entity';
import { GitHubIntegrationService } from '../../src/integrations/services/github-integration.service';
import { ProjectSecurityPolicyCommandService } from '../../src/projects/services/project-security-policy-command.service';
import { ProjectSecurityPolicyRepository } from '../../src/database/repositories/project-security-policy.repository';
import { ProjectSecurityPolicyQueryService } from '../../src/projects/services/project-security-policy-query.service';
import { ProjectCommandService } from '../../src/projects/services/project-command.service';
import { ProjectQueryService } from '../../src/projects/services/project-query.service';
import {
  PROJECT_MEMBER_COMMAND_TOKEN,
  type IProjectMemberCommand,
  ProjectRole,
} from '../../src/membership';
import {
  ISSUE_TRANSITION_TOKEN,
  type IIssueTransition,
} from '../../src/issues';
import { WorkflowEngineService } from '../../src/workflows/services/workflow-engine.service';
import { AutomationRulesService } from '../../src/workflows/services/automation-rules.service';
import { WorkflowTemplateService } from '../../src/workflows/services/workflow-template.service';
import {
  INVITE_COMMAND_TOKEN,
  type IInviteCommand,
  InviteStatus,
} from '../../src/invites';
import {
  BOARD_ORDERING_COMMAND_TOKEN,
  type IBoardOrderingCommand,
  BOARD_COMMAND_TOKEN,
  BOARD_COLUMN_COMMAND_TOKEN,
  type IBoardCommand,
  type IBoardColumnCommand,
} from '../../src/boards';
import { SPRINT_COMMAND_TOKEN, type ISprintCommand } from '../../src/sprints';
import {
  RELEASE_COMMAND_TOKEN,
  type IReleaseCommand,
} from '../../src/releases';
import { WebhooksService } from '../../src/webhooks/webhooks.service';
import { TaxonomyService } from '../../src/taxonomy/taxonomy.service';
import { CustomFieldsService } from '../../src/custom-fields/custom-fields.service';
import { WorkflowStatusesService } from '../../src/workflows/services/workflow-statuses.service';
import { WorkflowTransitionsService } from '../../src/workflows/services/workflow-transitions.service';
import {
  REPORT_DATA_PROVIDER_TOKEN,
  REPORT_EXPORTER_TOKEN,
  type IReportDataProvider,
  type IReportExporter,
  ReportFormat,
  ReportType,
} from '../../src/reports';
import { RevisionsService } from '../../src/revisions/revisions.service';
import { SESSION_STORE_TOKEN } from '../../src/session/constants/session.tokens';
import { ISessionStore } from '../../src/session/repositories/abstract/session-store.repository';
import { SessionStatus } from '../../src/session/entities/session.entity';

const kinds = [
  'project',
  'issue',
  'suggestion',
  'workflow',
  'rule',
  'execution',
  'board',
  'column',
  'status',
  'transition',
  'sprint',
  'release',
  'comment',
  'worklog',
  'attachment',
  'release-attachment',
  'issue-link',
  'label',
  'component',
  'definition',
  'invite',
  'webhook',
  'deployment-webhook',
  'revision',
  'revision-parent',
] as const;
function barrier() {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait, release };
}

describe('C3 real persisted target, revocation, cache and privilege boundaries', () => {
  let app: NestExpressApplication;
  let f: Awaited<ReturnType<typeof targetFixture>>;
  let authority: TargetAuthorizationService;
  let cache: Redis;
  let security: ISecurityStore;
  const rows: Partial<Record<AuthorizationTargetKind, AuthorizationTarget[]>> =
    {};
  const templates: string[] = [];
  const sessionIds: string[] = [];
  const extraClients = new Set<Redis>();
  const trace = (name: string, evidence: unknown) => {
    if (process.env.ZENITH_EVIDENCE_DIR)
      appendFileSync(
        join(process.env.ZENITH_EVIDENCE_DIR, 'C3_SECURITY_EXECUTIONS.jsonl'),
        JSON.stringify({ run: process.env.REDIS_KEY_PREFIX, name, evidence }) +
          '\n',
      );
  };
  const scope = <T>(work: () => Promise<T>, actor = f.lead) =>
    withTenantScope(app, actor.user, work);
  const authorize = (
    ref: AuthorizationTarget,
    actor = f.lead,
    permission = 'projects:view',
  ) => scope(() => authority.authorize(permission, [ref]), actor);
  async function insert(
    table: string,
    values: Record<string, unknown>,
  ): Promise<string> {
    if (table === 'issues' && values.version === undefined) values.version = 1;
    const keys = Object.keys(values);
    const [row] = await f.db.query<Array<{ id: string }>>(
      `INSERT INTO "${table}" (${keys.map((key) => `"${key}"`).join(',')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id`,
      Object.values(values),
    );
    return row.id;
  }
  async function membership(roleId: string | null) {
    await f.db.query(
      'INSERT INTO project_members ("projectId","userId","roleName","roleId") VALUES ($1,$2,$3,$4) ON CONFLICT ("projectId","userId") DO UPDATE SET "roleId"=EXCLUDED."roleId", "roleName"=EXCLUDED."roleName"',
      [f.a1.id, f.viewer.user.id, 'Viewer', roleId],
    );
  }
  async function grant(parentRoleId?: string) {
    const id = await insert('roles', {
      name: `C3 ${randomUUID()}`,
      organizationId: f.lead.organization.id,
      ...(parentRoleId ? { parentRoleId } : {}),
    });
    if (!parentRoleId)
      await f.db.query(
        'INSERT INTO role_permissions ("roleId","permissionId") SELECT $1,id FROM permissions WHERE resource=$2 AND action=$3',
        [id, 'projects', 'settings'],
      );
    await membership(id);
    return id;
  }

  beforeAll(async () => {
    app = await createApplication();
    f = await targetFixture(app);
    authority = app.get(TargetAuthorizationService);
    cache = app.get(CACHE_CLIENT_TOKEN);
    security = app.get(SECURITY_STORE_TOKEN);
    const [category] = await f.db.query<Array<{ id: string }>>(
      'SELECT id FROM workflow_categories LIMIT 1',
    );
    if (!category) throw new Error('Migrated category fixture is missing');
    for (let i = 0; i < 3; i++) {
      const project = [f.a1, f.a2, f.b1][i],
        actor = [f.lead, f.other, f.foreign][i],
        issue = f.issues[i];
      const ids: Partial<Record<AuthorizationTargetKind, string>> = {
        project: project.id,
        issue: issue.id,
        workflow: f.workflows[i].id,
      };
      ids.rule = await insert('automation_rules', {
        projectId: project.id,
        organizationId: project.organizationId,
        createdBy: actor.user.id,
        name: `C3 ${randomUUID()}`,
        triggerType: 'user_action',
        triggerConfig: JSON.stringify({ type: 'user_action', config: {} }),
        actions: '[]',
      });
      ids.suggestion = await insert('ai_suggestions', {
        issueId: issue.id,
        prediction: JSON.stringify({
          priority: IssuePriority.HIGH,
          confidence: 0.8,
        }),
        confidence: 0.8,
      });
      ids.execution = await insert('workflow_executions', {
        workflowId: ids.workflow,
        triggerEvent: 'c3',
        context: JSON.stringify({
          projectId: project.id,
          triggerEvent: 'c3',
          triggerData: {},
          variables: {},
        }),
      });
      ids.board = await insert('boards', {
        projectId: project.id,
        name: `C3 ${randomUUID()}`,
      });
      ids.status = await insert('workflow_statuses', {
        projectId: project.id,
        categoryId: category.id,
        name: `C3 ${randomUUID()}`,
      });
      ids.column = await insert('board_columns', {
        boardId: ids.board,
        statusId: ids.status,
        name: 'C3',
      });
      ids.transition = await insert('workflow_transitions', {
        projectId: project.id,
        toStatusId: ids.status,
        name: `C3 ${randomUUID()}`,
      });
      ids.sprint = await insert('sprints', {
        projectId: project.id,
        name: `C3 ${randomUUID()}`,
        startDate: '2026-10-10',
        endDate: '2026-10-24',
      });
      ids.release = await insert('releases', {
        projectId: project.id,
        name: `C3 ${randomUUID()}`,
      });
      ids.comment = await insert('comments', {
        issueId: issue.id,
        authorId: actor.user.id,
        content: 'C3 synthetic',
      });
      ids.worklog = await insert('work_logs', {
        projectId: project.id,
        issueId: issue.id,
        userId: actor.user.id,
        minutesSpent: 1,
      });
      ids.attachment = await insert('attachments', {
        projectId: project.id,
        issueId: issue.id,
        commentId: ids.comment,
        uploaderId: actor.user.id,
        filename: 'c3.txt',
        filepath: '/synthetic/c3.txt',
      });
      ids['release-attachment'] = await insert('release_attachments', {
        releaseId: ids.release,
        uploaderId: actor.user.id,
        filename: 'c3.txt',
        filepath: '/synthetic/c3.txt',
      });
      const secondIssue = await insert('issues', {
        projectId: project.id,
        title: 'C3 second issue',
      });
      ids['issue-link'] = await insert('issue_links', {
        sourceIssueId: issue.id,
        targetIssueId: secondIssue,
      });
      for (const kind of ['label', 'component'] as const)
        ids[kind] = await insert(`${kind}s`, {
          projectId: project.id,
          name: `C3 ${randomUUID()}`,
        });
      ids.definition = await insert('custom_field_definitions', {
        projectId: project.id,
        organizationId: project.organizationId,
        name: 'C3',
        type: 'text',
      });
      ids.invite = await insert('invites', {
        projectId: project.id,
        inviterId: actor.user.id,
        inviteeId: actor.user.id,
        role: 'Viewer',
        token: randomUUID(),
      });
      ids.webhook = await insert('webhooks', {
        projectId: project.id,
        url: 'https://example.invalid/c3',
        secret: 'synthetic-c3',
      });
      ids['deployment-webhook'] = await insert('deployment_webhooks', {
        projectId: project.id,
        name: 'C3',
        webhookUrl: 'https://example.invalid/c3',
      });
      ids.revision = await insert('revisions', {
        entityType: 'Issue',
        entityId: issue.id,
        snapshot: JSON.stringify(issue),
        action: 'UPDATE',
        changedBy: actor.user.id,
      });
      ids['revision-parent'] = issue.id;
      for (const kind of kinds) {
        const id = ids[kind];
        if (!id) throw new Error(`Unseeded target ${kind}`);
        (rows[kind] ??= []).push({
          kind,
          id,
          ...(kind === 'revision-parent' ? { entityType: 'Issue' } : {}),
        });
      }
      templates.push(
        await insert('workflow_templates', {
          organizationId: project.organizationId,
          createdBy: actor.user.id,
          name: 'C3',
          category: 'C3',
          templateDefinition: JSON.stringify({ nodes: [], connections: [] }),
          isPublic: false,
        }),
      );
      sessionIds.push(randomUUID());
      await insert('sessions', {
        sessionId: sessionIds[i],
        userId: actor.user.id,
        lastActivity: new Date(),
        expiresAt: new Date(Date.now() + 3600000),
      });
    }
  }, 90000);
  afterEach(async () => {
    await membership(f.roleId(ProjectRole.VIEWER));
    await f.db.query('UPDATE users SET "isActive"=true WHERE id=$1', [
      f.viewer.user.id,
    ]);
  });
  afterAll(async () => {
    for (const client of extraClients) client.disconnect();
    await closeSetupDatabase(app);
    await app?.close();
  });

  it('uses the C2 non-owner runtime and unchanged 79/316 RLS coverage', async () => {
    const [identity] = await app
      .get(DataSource)
      .query<
        Array<{ role: string; rolsuper: boolean; rolbypassrls: boolean }>
      >('SELECT current_user role,r.rolsuper,r.rolbypassrls FROM pg_roles r WHERE rolname=current_user');
    expect(identity).toEqual({
      role: 'zenith_c2_app',
      rolsuper: false,
      rolbypassrls: false,
    });
    const [coverage] = await f.db.query<
      Array<{ tables: number; policies: number }>
    >(
      "SELECT count(DISTINCT c.oid)::int tables,count(p.oid)::int policies FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_policy p ON p.polrelid=c.oid WHERE n.nspname='public' AND c.relrowsecurity",
    );
    expect(coverage).toEqual({ tables: 79, policies: 316 });
    trace('runtime/RLS', { identity, coverage });
  });
  it.each(kinds)(
    'resolves %s from actual persistence: positive/A2/B1/forged parent',
    async (kind) => {
      const refs = rows[kind]!;
      await expect(authorize(refs[0])).resolves.toMatchObject({
        projectId: f.a1.id,
      });
      await expect(authorize(refs[1])).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(authorize(refs[2])).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(
        scope(() =>
          authority.authorize('projects:view', [
            { kind: 'project', id: f.a1.id },
            refs[1],
          ]),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      trace(`target:${kind}`, {
        actor: f.lead.user.id,
        permission: 'projects:view',
        persisted: [f.a1.id, f.a2.id, f.b1.id],
        targets: refs,
        results: ['allow', '403', '403', '403 forged A1'],
      });
    },
  );
  it.each(['missing', 'malformed', 'deleted'] as const)(
    'rejects a %s persisted project target',
    async (kind) => {
      const id = kind === 'malformed' ? 'invalid' : randomUUID();
      if (kind === 'deleted')
        await insert('projects', {
          id,
          name: `C3 deleted ${randomUUID()}`,
          key: randomUUID(),
          organizationId: f.a1.organizationId,
          deletedAt: new Date(),
        });
      await expect(authorize({ kind: 'project', id })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    },
  );
  it('rejects corrupt indirect relationships across same-org projects', async () => {
    const id = await insert('attachments', {
      projectId: f.a1.id,
      issueId: f.issues[1].id,
      uploaderId: f.lead.user.id,
      filename: 'bad',
      filepath: '/synthetic/bad',
    });
    await expect(authorize({ kind: 'attachment', id })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
  it('binds a revision to its actual entity rather than another allowed entity', async () => {
    const other = await insert('issues', {
      projectId: f.a1.id,
      title: 'Allowed but different',
    });
    await expect(
      scope(() =>
        authority.authorize('projects:view', [
          rows.revision![0],
          { kind: 'revision-parent', id: other, entityType: 'Issue' },
        ]),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('allows owned templates and rejects other private/foreign templates', async () => {
    await expect(
      scope(() => authority.authorizeTemplate(templates[0], true)),
    ).resolves.toBeUndefined();
    for (const id of templates.slice(1))
      await expect(
        scope(() => authority.authorizeTemplate(id, false)),
      ).rejects.toBeInstanceOf(ForbiddenException);
    await f.db.query(
      'UPDATE workflow_templates SET "isPublic"=true WHERE id=$1',
      [templates[1]],
    );
    await expect(
      scope(() => authority.authorizeTemplate(templates[1], false)),
    ).resolves.toBeUndefined();
    await expect(
      scope(() => authority.authorizeTemplate(templates[1], true)),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it.each([
    'remove',
    'downgrade',
    'null role',
    'inactive',
    'permission',
    'role deleted',
    'parent permission',
  ] as const)(
    'denies a warm snapshot after committed %s revocation',
    async (kind) => {
      let role = await grant();
      if (kind === 'parent permission') role = await grant(role);
      await expect(
        authorize(
          { kind: 'project', id: f.a1.id },
          f.viewer,
          'projects:settings',
        ),
      ).resolves.toBeDefined();
      if (kind === 'remove')
        await f.db.query(
          'DELETE FROM project_members WHERE "projectId"=$1 AND "userId"=$2',
          [f.a1.id, f.viewer.user.id],
        );
      if (kind === 'downgrade') await membership(f.roleId(ProjectRole.VIEWER));
      if (kind === 'null role') await membership(null);
      if (kind === 'inactive')
        await f.db.query('UPDATE users SET "isActive"=false WHERE id=$1', [
          f.viewer.user.id,
        ]);
      if (kind === 'permission')
        await f.db.query('DELETE FROM role_permissions WHERE "roleId"=$1', [
          role,
        ]);
      if (kind === 'role deleted')
        await f.db.query('DELETE FROM roles WHERE id=$1', [role]);
      if (kind === 'parent permission')
        await f.db.query(
          'DELETE FROM role_permissions WHERE "roleId"=(SELECT "parentRoleId" FROM roles WHERE id=$1)',
          [role],
        );
      await expect(
        authorize(
          { kind: 'project', id: f.a1.id },
          f.viewer,
          'projects:settings',
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      trace(`revocation:${kind}`, {
        role,
        actor: f.viewer.user.id,
        project: f.a1.id,
        result: '403 after committed change; no cache deletion required',
      });
    },
  );
  it('requires explicit settings even when a custom role claims the Lead label', async () => {
    const id = await insert('roles', {
      name: 'False lead ' + randomUUID(),
      organizationId: f.a1.organizationId,
    });
    await membership(id);
    await f.db.query(
      'UPDATE project_members SET "roleName"=$1 WHERE "projectId"=$2 AND "userId"=$3',
      ['ProjectLead', f.a1.id, f.viewer.user.id],
    );
    await expect(
      authorize(
        { kind: 'project', id: f.a1.id },
        f.viewer,
        'projects:settings',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('does not allow a same-tenant administrator into an unrelated project', async () => {
    await expect(authorize(rows.workflow![0], f.admin)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
  it('denies a corrupt permission snapshot and recovers after replacement', async () => {
    const role = await grant();
    const key = `rbac:role-perms:${role}`;
    await cache.set(key, JSON.stringify({ allow: true }));
    await expect(
      authorize(
        { kind: 'project', id: f.a1.id },
        f.viewer,
        'projects:settings',
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    await cache.del(key);
    await expect(
      authorize(
        { kind: 'project', id: f.a1.id },
        f.viewer,
        'projects:settings',
      ),
    ).resolves.toBeDefined();
  });
  it('denies Redis disconnect and resumes only after a ready reconnect', async () => {
    await grant();
    cache.disconnect();
    try {
      await expect(
        authorize(
          { kind: 'project', id: f.a1.id },
          f.viewer,
          'projects:settings',
        ),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
    } finally {
      await cache.connect();
    }
    await expect(
      authorize(
        { kind: 'project', id: f.a1.id },
        f.viewer,
        'projects:settings',
      ),
    ).resolves.toBeDefined();
  });
  it('does not report a successful permission invalidation when Redis denies DEL', async () => {
    const username = 'c3_' + randomUUID().replaceAll('-', '');
    const admin = new Redis(process.env.TEST_REDIS_URL!);
    let client: Redis | undefined;
    try {
      await admin.acl(
        'SETUSER',
        username,
        'on',
        '>synthetic-c3-acl',
        '~*',
        '+get',
        '+set',
        '+ping',
        '+info',
      );
      const url = new URL(process.env.TEST_REDIS_URL!);
      url.username = username;
      url.password = 'synthetic-c3-acl';
      client = new Redis(url.href);
      await client.ping();
      const { RedisSecurityStore } =
        await import('../../src/cache/providers/redis-security-store.provider');
      const { RedisPermissionCacheStore } =
        await import('../../src/rbac/cache/redis-permission-cache.store');
      const { CACHE_INVALIDATOR_TOKEN } =
        await import('../../src/cache/constants/cache.tokens');
      const store = new RedisPermissionCacheStore(
        new RedisSecurityStore(client),
        app.get(CACHE_INVALIDATOR_TOKEN),
      );
      await expect(store.invalidate(randomUUID())).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    } finally {
      client?.disconnect();
      await admin.acl('DELUSER', username);
      await admin.quit();
    }
  });
  it('returns unavailable on actual policy DEL refusal and refreshes the committed stronger policy', async () => {
    const command = app.get(ProjectSecurityPolicyCommandService);
    const query = app.get(ProjectSecurityPolicyQueryService);
    await scope(() =>
      command.update(f.a1.id, f.lead.user.id, { require2FA: false }),
    );
    await scope(() => query.getPolicy(f.a1.id));
    await cache.acl('SETUSER', 'default', '-del');
    try {
      await expect(
        scope(() =>
          command.update(f.a1.id, f.lead.user.id, { require2FA: true }),
        ),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      const [persisted] = await f.db.query<
        Array<{ require2FA: boolean; updatedById: string }>
      >(
        'SELECT "require2FA","updatedById" FROM project_security_policies WHERE "projectId"=$1',
        [f.a1.id],
      );
      expect(persisted).toEqual({
        require2FA: true,
        updatedById: f.lead.user.id,
      });
      await expect(
        scope(() => query.getPolicy(f.a1.id)),
      ).resolves.toMatchObject({ require2FA: true });
      trace('policy:DEL-refusal', {
        result: 503,
        databaseCommitted: true,
        refreshedRequire2FA: true,
      });
    } finally {
      await cache.acl('SETUSER', 'default', '+del');
    }
  });
  it('denies actual target SELECT failure without treating it as an authorization miss', async () => {
    await f.db.query('REVOKE SELECT ON workflows FROM zenith_c2_app');
    try {
      await expect(authorize(rows.workflow![0])).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    } finally {
      await f.db.query('GRANT SELECT ON workflows TO zenith_c2_app');
    }
    await expect(authorize(rows.workflow![0])).resolves.toBeDefined();
  });
  it('rejects a stale cache written after permission removal, including a separate application process', async () => {
    const role = await grant(),
      key = `rbac:role-perms:${role}`,
      gate = barrier(),
      read = barrier();
    const other = new Redis({ ...cache.options, lazyConnect: true });
    extraClients.add(other);
    await other.connect();
    const stale = (async () => {
      const permissions = await f.db.query<Array<{ key: string }>>(
        'SELECT p.resource||\':\'||p.action key FROM permissions p JOIN role_permissions rp ON rp."permissionId"=p.id WHERE rp."roleId"=$1',
        [role],
      );
      read.release();
      await gate.wait;
      await other.set(key, JSON.stringify(permissions.map((p) => p.key)));
      return permissions;
    })();
    try {
      await Promise.race([read.wait, stale]);
      await f.db.query('DELETE FROM role_permissions WHERE "roleId"=$1', [
        role,
      ]);
      gate.release();
      const old = await stale;
      expect(old.map((p) => p.key)).toContain('projects:settings');
      const child = spawn(
        process.execPath,
        ['test/harness/target-authorization-process.cjs'],
        {
          env: {
            ...process.env,
            ZENITH_C3_SUBJECT: JSON.stringify({
              actor: {
                id: f.viewer.user.id,
                organizationId: f.a1.organizationId,
              },
              projectId: f.a1.id,
            }),
          },
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
      let output = '';
      child.stdout.on('data', (data: Buffer) => {
        output += data.toString();
      });
      child.stderr.on('data', (data: Buffer) => {
        output += data.toString();
      });
      const exit = await new Promise<number | null>((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', resolve);
      });
      expect(exit).toBe(0);
      expect(output).toContain(
        'C3_RESULT {"outcome":403,"role":"zenith_c2_app"}',
      );
      await expect(
        authorize(
          { kind: 'project', id: f.a1.id },
          f.viewer,
          'projects:settings',
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      trace('concurrency:stale-role-repopulation', {
        barrier:
          'PG snapshot read -> pending independent Redis write -> PG grant DELETE commits -> stale write releases -> independently booted app denies',
        role,
        result: 403,
        childExit: exit,
      });
    } finally {
      gate.release();
      try {
        await stale;
      } finally {
        other.disconnect();
      }
    }
  }, 90000);
  it('admits before removal commits and denies every fresh request after commit on distinct PG connections', async () => {
    await grant();
    const writer = f.db.createQueryRunner();
    await writer.connect();
    await writer.startTransaction();
    try {
      const pidRows: unknown = await writer.query(
        'SELECT pg_backend_pid() pid',
      );
      if (
        !Array.isArray(pidRows) ||
        !pidRows[0] ||
        typeof (pidRows[0] as { pid?: unknown }).pid !== 'number'
      )
        throw new Error('Writer connection identity missing');
      const writePid = (pidRows[0] as { pid: number }).pid;
      await writer.query(
        'DELETE FROM project_members WHERE "projectId"=$1 AND "userId"=$2',
        [f.a1.id, f.viewer.user.id],
      );
      await expect(
        authorize(
          { kind: 'project', id: f.a1.id },
          f.viewer,
          'projects:settings',
        ),
      ).resolves.toBeDefined();
      await writer.commitTransaction();
      await expect(
        authorize(
          { kind: 'project', id: f.a1.id },
          f.viewer,
          'projects:settings',
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      trace('concurrency:membership-commit', {
        writePid,
        barrier:
          'Uncommitted DELETE overlaps real authority SELECT; COMMIT completes before fresh request',
        after: 403,
      });
    } finally {
      if (writer.isTransactionActive) await writer.rollbackTransaction();
      await writer.release();
    }
  });
  it('returns current policy after an overlapping stale policy writer repopulates Redis', async () => {
    const command = app.get(ProjectSecurityPolicyCommandService),
      query = app.get(ProjectSecurityPolicyQueryService);
    await scope(() =>
      command.update(f.a1.id, f.lead.user.id, { require2FA: false }),
    );
    await scope(() => query.getPolicy(f.a1.id));
    const key = `default:project:${f.a1.id}:security-policy`,
      gate = barrier(),
      read = barrier(),
      other = new Redis({ ...cache.options, lazyConnect: true });
    extraClients.add(other);
    await other.connect();
    const stale = (async () => {
      const old = await other.get(key);
      if (!old) throw new Error('Warm policy missing');
      read.release();
      await gate.wait;
      await other.set(key, old);
    })();
    try {
      await Promise.race([read.wait, stale]);
      await scope(() =>
        command.update(f.a1.id, f.lead.user.id, { require2FA: true }),
      );
      gate.release();
      await stale;
      const current = await scope(() => query.getPolicy(f.a1.id));
      expect(current?.require2FA).toBe(true);
      trace('concurrency:policy-repopulation', {
        barrier:
          'Warm read -> held separate-client write -> authorized PATCH commits+DEL -> stale write -> fresh PG-backed read',
        require2FA: current?.require2FA,
      });
    } finally {
      gate.release();
      try {
        await stale;
      } finally {
        other.disconnect();
      }
    }
  });
  it('preserves committed security fields during overlapping disjoint policy PATCHes', async () => {
    const command = app.get(ProjectSecurityPolicyCommandService);
    const repository = app.get<ProjectSecurityPolicyRepository>(
      ProjectSecurityPolicyRepository,
    );
    await scope(() =>
      command.update(f.a1.id, f.lead.user.id, {
        require2FA: false,
        notifyOnAccessDenied: true,
      }),
    );
    const held = barrier(),
      release = barrier();
    const apply = repository.applyPatch.bind(
      repository,
    ) as ProjectSecurityPolicyRepository['applyPatch'];
    const order: string[] = [];
    const spy = jest
      .spyOn(repository, 'applyPatch')
      .mockImplementation(async (projectId, patch, updatedById) => {
        if (patch.notifyOnAccessDenied === false) {
          const before = await repository.findByProject(projectId);
          expect(before?.require2FA).toBe(false);
          order.push('notification PATCH overlaps actual PG read');
          held.release();
          await release.wait;
        }
        return apply(projectId, patch, updatedById);
      });
    const notification = scope(() =>
      command.update(f.a1.id, f.lead.user.id, { notifyOnAccessDenied: false }),
    );
    try {
      await Promise.race([held.wait, notification]);
      await scope(() =>
        command.update(f.a1.id, f.lead.user.id, { require2FA: true }),
      );
      order.push('2FA PATCH committed');
      release.release();
      await notification;
      order.push('notification PATCH committed');
      const after = await scope(() => repository.findByProject(f.a1.id));
      expect(after).toMatchObject({
        require2FA: true,
        notifyOnAccessDenied: false,
      });
      trace('concurrency:disjoint-policy-PATCH', {
        barrier:
          'Hold authorized notification PATCH before real atomic write; commit 2FA PATCH; release first write',
        order,
        require2FA: after?.require2FA,
        notifyOnAccessDenied: after?.notifyOnAccessDenied,
      });
    } finally {
      release.release();
      try {
        await notification;
      } finally {
        spy.mockRestore();
      }
    }
  });
  it('atomically creates one policy for overlapping first PATCHes without losing supplied fields', async () => {
    await f.db.query(
      'DELETE FROM project_security_policies WHERE "projectId"=$1',
      [f.a1.id],
    );
    const command = app.get(ProjectSecurityPolicyCommandService);
    await Promise.all([
      scope(() =>
        command.update(f.a1.id, f.lead.user.id, { require2FA: true }),
      ),
      scope(() =>
        command.update(f.a1.id, f.lead.user.id, {
          notifyOnAccessDenied: false,
        }),
      ),
    ]);
    const after = await f.db.query<
      Array<{ require2FA: boolean; notifyOnAccessDenied: boolean }>
    >(
      'SELECT "require2FA","notifyOnAccessDenied" FROM project_security_policies WHERE "projectId"=$1',
      [f.a1.id],
    );
    expect(after).toEqual([{ require2FA: true, notifyOnAccessDenied: false }]);
    trace('concurrency:first-policy-PATCH', {
      policyRows: after.length,
      ...after[0],
    });
  });
  it('rejects a foreign cached policy and ignores a stale weaker policy after PG refresh', async () => {
    const key = `project:${f.a1.id}:security-policy`,
      query = app.get(ProjectSecurityPolicyQueryService);
    await security.set(key, { projectId: f.b1.id }, { ttl: 30 });
    await expect(scope(() => query.getPolicy(f.a1.id))).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await security.del(key);
    expect((await scope(() => query.getPolicy(f.a1.id)))?.require2FA).toBe(
      true,
    );
  });
  it.each(['stalled', 'cycle', 'history', 'risk'] as const)(
    'authorizes direct %s analytics before data or warm cache reads',
    async (kind) => {
      const invoke = (
        projectId: string,
        sprintId: string,
      ): Promise<unknown> => {
        if (kind === 'stalled')
          return app
            .get<IStalledIssuesQuery>(STALLED_ISSUES_QUERY_TOKEN)
            .getStalledIssues(projectId);
        if (kind === 'cycle')
          return app
            .get<ICycleTimeQuery>(CYCLE_TIME_QUERY_TOKEN)
            .calculateProjectCycleTime(projectId);
        if (kind === 'history')
          return app
            .get<IHistoricalMetricsQuery>(HISTORICAL_METRICS_QUERY_TOKEN)
            .getHistoricalMetrics(
              projectId,
              MetricType.CYCLE_TIME,
              '2026-10-01',
              '2026-10-31',
            );
        return app
          .get<ISprintRiskQuery>(SPRINT_RISK_QUERY_TOKEN)
          .calculateSprintRisk(projectId, sprintId, f.lead.user.id);
      };
      await f.db.query(
        'UPDATE issues SET "updatedAt"=NOW()-INTERVAL \'10 days\' WHERE id=ANY($1::uuid[])',
        [f.issues.map((i) => i.id)],
      );
      const dataCache = app.get<ICacheStore>(CACHE_STORE_TOKEN);
      if (kind === 'risk')
        for (let i = 0; i < 3; i++) {
          const project = [f.a1, f.a2, f.b1][i];
          const key = buildCacheKey(
            `sprintrisk:${project.id}:${rows.sprint![i].id}`,
            { namespace: 'analytics' },
          );
          expect(
            await cache.set(
              key,
              JSON.stringify({
                score: 1,
                level: 'Low',
                factors: [],
                calculatedAt: new Date().toISOString(),
              }),
            ),
          ).toBe('OK');
          expect(await cache.get(key)).not.toBeNull();
        }
      const cacheReads = jest.spyOn(dataCache, 'get');
      const result = await scope(() => invoke(f.a1.id, rows.sprint![0].id));
      const ownCacheReads = cacheReads.mock.calls.length;
      if (kind === 'stalled')
        expect(result).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: f.issues[0].id,
              title: f.issues[0].title,
              projectId: f.a1.id,
            }),
          ]),
        );
      for (let i = 1; i < 3; i++)
        await expect(
          scope(() => invoke([f.a1, f.a2, f.b1][i].id, rows.sprint![i].id)),
        ).rejects.toBeInstanceOf(ForbiddenException);
      await f.db.query(
        'DELETE FROM project_members WHERE "projectId"=$1 AND "userId"=$2',
        [f.a1.id, f.lead.user.id],
      );
      try {
        await expect(
          scope(() => invoke(f.a1.id, rows.sprint![0].id)),
        ).rejects.toBeInstanceOf(ForbiddenException);
      } finally {
        await f.db.query(
          'INSERT INTO project_members ("projectId","userId","roleName","roleId") VALUES ($1,$2,$3,$4)',
          [
            f.a1.id,
            f.lead.user.id,
            'ProjectLead',
            f.roleId(ProjectRole.PROJECT_LEAD),
          ],
        );
      }
      expect(cacheReads.mock.calls).toHaveLength(ownCacheReads);
      cacheReads.mockRestore();
      trace(`analytics:${kind}:direct`, {
        own: 'allowed',
        sameOrgOther: 403,
        foreignOrg: 403,
        removedMember: 403,
        actualRedisSnapshot: kind === 'risk',
        deniedBeforeCache: true,
      });
    },
  );
  it('rejects direct analytics sprint/project mismatch and forged actor before warm cache', async () => {
    const risk = app.get<ISprintRiskQuery>(SPRINT_RISK_QUERY_TOKEN);
    await expect(
      scope(() =>
        risk.calculateSprintRisk(f.a1.id, rows.sprint![1].id, f.lead.user.id),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() =>
        risk.calculateSprintRisk(f.a1.id, rows.sprint![0].id, f.other.user.id),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('binds direct suggestion create/read/accept/reject to the persisted issue and trusted reviewer', async () => {
    const suggestions = app.get(SuggestionsService);
    for (let i = 1; i < 3; i++) {
      await expect(
        scope(() =>
          suggestions.create({
            issueId: f.issues[i].id,
            prediction: { confidence: 0.8 },
          }),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        scope(() => suggestions.findPendingForIssue(f.issues[i].id)),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        scope(() => suggestions.accept(rows.suggestion![i].id, f.lead.user.id)),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        scope(() => suggestions.reject(rows.suggestion![i].id, f.lead.user.id)),
      ).rejects.toBeInstanceOf(ForbiddenException);
      const [after] = await f.db.query<
        Array<{ status: string; reviewedById: string | null }>
      >('SELECT status,"reviewedById" FROM ai_suggestions WHERE id=$1', [
        rows.suggestion![i].id,
      ]);
      expect(after).toEqual({ status: 'pending', reviewedById: null });
    }
    await expect(
      scope(() => suggestions.accept(rows.suggestion![0].id, f.other.user.id)),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const created = await scope(() =>
      suggestions.create({
        issueId: f.issues[0].id,
        prediction: { priority: IssuePriority.HIGH, confidence: 0.8 },
      }),
    );
    expect(
      (await scope(() => suggestions.findPendingForIssue(f.issues[0].id))).map(
        (s) => s.id,
      ),
    ).toContain(created.id);
    const accepted = await scope(() =>
      suggestions.accept(created.id, f.lead.user.id),
    );
    expect(accepted.suggestion).toMatchObject({
      status: 'accepted',
      reviewedById: f.lead.user.id,
    });
    expect(accepted.issue.priority).toBe(IssuePriority.HIGH);
    const rejected = await scope(() =>
      suggestions.reject(rows.suggestion![0].id, f.lead.user.id),
    );
    expect(rejected).toMatchObject({
      status: 'rejected',
      reviewedById: f.lead.user.id,
    });
    trace('suggestion:direct', {
      ownCreateReadAcceptReject: 'allowed',
      foreignCreateReadAcceptReject: 403,
      afterForeign: 'pending/no reviewer',
      forgedActor: 403,
    });
  });
  it('contains aggregate suggestion and prediction reads without returning project data', async () => {
    const suggestions = app.get(SuggestionsService),
      predictions = app.get(PredictionAnalyticsService);
    for (const invoke of [
      () => suggestions.findAllPending(),
      () => suggestions.getAccuracyStats(),
      () => predictions.getShadowModeStats(),
      () => predictions.getOutliers(),
      () => predictions.getPendingReview(),
    ])
      await expect(scope<unknown>(invoke)).rejects.toMatchObject({
        status: 501,
      });
  });
  it('binds direct GitHub link reads/writes/removal to the actual persisted project mapping', async () => {
    const integrationId = await insert('integrations', {
      name: 'C3 direct mapping',
      type: 'github',
      config: '{}',
      authConfig: '{"type":"oauth"}',
      organizationId: f.a1.organizationId,
    });
    const github = app.get(GitHubIntegrationService);
    await scope(() =>
      github.registerRepositoryProjectLink(
        integrationId,
        'c3/own',
        f.a1.id,
        f.a1.key,
      ),
    );
    expect(
      await scope(() =>
        github.getProjectRepositoryLink(integrationId, f.a1.id),
      ),
    ).toMatchObject({ repositoryFullName: 'c3/own' });
    const foreignMapping = await insert('external_data', {
      integrationId,
      externalId: 'c3/other',
      externalType: 'repo_project_link',
      rawData: JSON.stringify({ projectId: f.a2.id, projectKey: f.a2.key }),
    });
    await expect(
      scope(() => github.getProjectRepositoryLink(integrationId, f.a2.id)),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() =>
        github.registerRepositoryProjectLink(
          integrationId,
          'c3/other',
          f.a2.id,
          f.a2.key,
        ),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() =>
        github.registerRepositoryProjectLink(
          integrationId,
          'c3/other',
          f.a1.id,
          f.a1.key,
        ),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() =>
        github.unregisterRepositoryProjectLink(integrationId, 'c3/other'),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() =>
        github.unregisterRepositoryProjectLink(
          integrationId,
          'c3/other',
          f.a1.id,
        ),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() => github.unlinkProjectFromRepository(integrationId, f.a2.id)),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const [after] = await f.db.query<Array<{ projectId: string }>>(
      'SELECT "rawData"->>\'projectId\' AS "projectId" FROM external_data WHERE id=$1',
      [foreignMapping],
    );
    expect(after.projectId).toBe(f.a2.id);
    expect(
      await scope(() =>
        github.unlinkProjectFromRepository(integrationId, f.a1.id),
      ),
    ).toBe(true);
    expect(
      await scope(() =>
        github.getProjectRepositoryLink(integrationId, f.a1.id),
      ),
    ).toBeNull();
    trace('github-project-link:direct', {
      ownCreateReadDelete: 'allowed',
      foreignReadWriteDelete: 403,
      forgedRemap: 403,
      actualForeignAfter: after.projectId,
    });
    await f.db.query('DELETE FROM external_data WHERE "integrationId"=$1', [
      integrationId,
    ]);
    await f.db.query('DELETE FROM integrations WHERE id=$1', [integrationId]);
  });
  it('serializes two actual first repository mappings without stealing the other project target', async () => {
    const integrationId = await insert('integrations', {
      name: 'C3 mapping overlap',
      type: 'github',
      config: '{}',
      authConfig: '{"type":"oauth"}',
      organizationId: f.a1.organizationId,
    });
    const writer = f.db.createQueryRunner(),
      github = app.get(GitHubIntegrationService);
    await writer.connect();
    await writer.startTransaction();
    await writer.query('SELECT id FROM integrations WHERE id=$1 FOR UPDATE', [
      integrationId,
    ]);
    const [writerIdentity] = (await writer.query(
      'SELECT pg_backend_pid() AS pid',
    )) as Array<{ pid: number }>;
    const writes = [
      scope(() =>
        github.registerRepositoryProjectLink(
          integrationId,
          'c3/race',
          f.a1.id,
          f.a1.key,
        ),
      ),
      scope(
        () =>
          github.registerRepositoryProjectLink(
            integrationId,
            'c3/race',
            f.a2.id,
            f.a2.key,
          ),
        f.other,
      ),
    ];
    const completed = Promise.allSettled(writes);
    try {
      const deadline = Date.now() + 6000;
      let waiting: Array<{ pid: number; blockers: number[] }> = [];
      while (Date.now() < deadline) {
        waiting = await f.db.query<Array<{ pid: number; blockers: number[] }>>(
          "SELECT pid, pg_blocking_pids(pid) AS blockers FROM pg_stat_activity WHERE usename='zenith_c2_app' AND wait_event_type='Lock' AND query LIKE '%integration%'",
        );
        if (waiting.length >= 2) break;
        await new Promise((resolve) => setTimeout(resolve, 15));
      }
      expect(waiting.length).toBeGreaterThanOrEqual(2);
      expect(
        waiting.some((row) => row.blockers.includes(writerIdentity.pid)),
      ).toBe(true);
      await writer.commitTransaction();
      const results = await completed;
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const refused = results.find((r) => r.status === 'rejected');
      expect(
        refused?.status === 'rejected' ? refused.reason : undefined,
      ).toBeInstanceOf(ForbiddenException);
      const after = await f.db.query<Array<{ projectId: string }>>(
        'SELECT "rawData"->>\'projectId\' AS "projectId" FROM external_data WHERE "integrationId"=$1',
        [integrationId],
      );
      expect(after).toHaveLength(1);
      expect([f.a1.id, f.a2.id]).toContain(after[0].projectId);
      trace('concurrency:repository-mapping-slot', {
        barrier:
          'Owner holds real parent FOR UPDATE; two non-owner backend PIDs wait; release; first commit wins and different-project overwrite403',
        waiting,
        writerPid: writerIdentity.pid,
        after,
      });
    } finally {
      if (writer.isTransactionActive) await writer.rollbackTransaction();
      const terminal = await completed;
      trace(
        'concurrency:repository-mapping-terminal',
        terminal.map((r) =>
          r.status === 'fulfilled'
            ? { status: r.status }
            : {
                status: r.status,
                error:
                  r.reason instanceof Error
                    ? r.reason.message
                    : String(r.reason),
              },
        ),
      );
      await writer.release();
      await f.db.query('DELETE FROM external_data WHERE "integrationId"=$1', [
        integrationId,
      ]);
      await f.db.query('DELETE FROM integrations WHERE id=$1', [integrationId]);
    }
  });
  it('enforces direct project mutation and membership commands without HTTP', async () => {
    await expect(
      scope(() =>
        app
          .get(ProjectCommandService)
          .update(f.a2.id, { name: 'Unauthorized' }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() => app.get(ProjectQueryService).findById(f.a2.id)),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() =>
        app.get<IProjectMemberCommand>(PROJECT_MEMBER_COMMAND_TOKEN).addMember({
          projectId: f.a2.id,
          userId: f.lead.user.id,
          roleName: ProjectRole.PROJECT_LEAD,
          actorRole: ProjectRole.PROJECT_LEAD,
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const [count] = await f.db.query<Array<{ n: number }>>(
      'SELECT count(*)::int n FROM project_members WHERE "projectId"=$1 AND "userId"=$2',
      [f.a2.id, f.lead.user.id],
    );
    expect(count.n).toBe(0);
  });
  it('enforces direct issue, workflow and rule action contexts before writes', async () => {
    await expect(
      scope(() =>
        app
          .get<IIssueTransition>(ISSUE_TRANSITION_TOKEN)
          .updateStatus(f.a1.id, f.issues[1].id, 'Done', f.lead.user.id),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const context = {
      projectId: f.a1.id,
      issueId: f.issues[1].id,
      userId: f.lead.user.id,
      triggerEvent: 'c3',
      triggerData: {},
      variables: {},
    };
    await expect(
      scope(() =>
        app
          .get(WorkflowEngineService)
          .executeWorkflow(f.workflows[0].id, context),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() =>
        app.get(AutomationRulesService).executeRule(rows.rule![0].id, context),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('rejects an unauthorized same-org issue inside a direct bulk ordering operation', async () => {
    const ordering = app.get<IBoardOrderingCommand>(
      BOARD_ORDERING_COMMAND_TOKEN,
    );
    const [before] = await f.db.query<
      Array<{ statusId: string | null; backlogOrder: number }>
    >('SELECT "statusId","backlogOrder" FROM issues WHERE id=$1', [
      f.issues[0].id,
    ]);
    await expect(
      scope(() =>
        ordering.reorderIssues(
          f.a1.id,
          rows.board![0].id,
          rows.column![0].id,
          [f.issues[0].id, f.issues[1].id],
          f.lead.user.id,
        ),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const [after] = await f.db.query<
      Array<{ statusId: string | null; backlogOrder: number }>
    >('SELECT "statusId","backlogOrder" FROM issues WHERE id=$1', [
      f.issues[0].id,
    ]);
    expect(after).toEqual(before);
  });
  it('binds accepted invitation membership and status to the persisted invitation atomically', async () => {
    const inviteId = await insert('invites', {
      projectId: f.a1.id,
      inviterId: f.lead.user.id,
      inviteeId: f.other.user.id,
      role: 'Viewer',
      token: randomUUID(),
      status: 'Pending',
      expiresAt: new Date(Date.now() + 60000),
    });
    const invites = app.get<IInviteCommand>(INVITE_COMMAND_TOKEN);
    try {
      await expect(
        scope(
          () =>
            invites.respondToInvite({
              inviteId,
              userId: f.other.user.id,
              accept: true,
            }),
          f.other,
        ),
      ).resolves.toMatchObject({
        status: InviteStatus.Accepted,
        projectId: f.a1.id,
      });
      const [member] = await f.db.query<
        Array<{ roleId: string; roleName: string }>
      >(
        'SELECT "roleId","roleName" FROM project_members WHERE "projectId"=$1 AND "userId"=$2',
        [f.a1.id, f.other.user.id],
      );
      expect(member).toEqual({
        roleId: f.roleId(ProjectRole.VIEWER),
        roleName: 'Viewer',
      });
      const [invite] = await f.db.query<Array<{ status: string }>>(
        'SELECT status FROM invites WHERE id=$1',
        [inviteId],
      );
      expect(invite.status).toBe('Accepted');
      await expect(
        authorize({ kind: 'project', id: f.a1.id }, f.other),
      ).resolves.toBeDefined();
    } finally {
      await f.db.query(
        'DELETE FROM project_members WHERE "projectId"=$1 AND "userId"=$2',
        [f.a1.id, f.other.user.id],
      );
    }
  });
  it.each([
    'wrong actor',
    'expired',
    'revoked inviter',
    'wrong project',
  ] as const)(
    'denies invitation membership with %s and leaves no membership',
    async (reason) => {
      const inviteId = await insert('invites', {
        projectId: f.a1.id,
        inviterId: f.lead.user.id,
        inviteeId: f.other.user.id,
        role: 'Viewer',
        token: randomUUID(),
        status: 'Pending',
        expiresAt: new Date(
          Date.now() + (reason === 'expired' ? -60000 : 60000),
        ),
      });
      try {
        if (reason === 'revoked inviter')
          await f.db.query(
            'UPDATE project_members SET "roleId"=NULL WHERE "projectId"=$1 AND "userId"=$2',
            [f.a1.id, f.lead.user.id],
          );
        const request =
          reason === 'wrong project'
            ? scope(
                () =>
                  app
                    .get<IProjectMemberCommand>(PROJECT_MEMBER_COMMAND_TOKEN)
                    .addMember({
                      projectId: f.a2.id,
                      userId: f.other.user.id,
                      roleName: ProjectRole.VIEWER,
                      inviteId,
                    }),
                f.other,
              )
            : scope(
                () =>
                  app
                    .get<IInviteCommand>(INVITE_COMMAND_TOKEN)
                    .respondToInvite({
                      inviteId,
                      userId:
                        reason === 'wrong actor'
                          ? f.viewer.user.id
                          : f.other.user.id,
                      accept: true,
                    }),
                reason === 'wrong actor' ? f.viewer : f.other,
              );
        await expect(request).rejects.toMatchObject({
          status: reason === 'expired' ? 400 : 403,
        });
        const [state] = await f.db.query<
          Array<{ members: number; status: string }>
        >(
          'SELECT (SELECT count(*)::int FROM project_members WHERE "projectId"=$1 AND "userId"=$2) members,status FROM invites WHERE id=$3',
          [f.a1.id, f.other.user.id, inviteId],
        );
        expect(state.members).toBe(0);
        expect(state.status).toBe(reason === 'expired' ? 'Expired' : 'Pending');
      } finally {
        await f.db.query(
          'UPDATE project_members SET "roleId"=$3 WHERE "projectId"=$1 AND "userId"=$2',
          [f.a1.id, f.lead.user.id, f.roleId(ProjectRole.PROJECT_LEAD)],
        );
      }
    },
  );
  it('ignores supplied identity and ownership fields in policy, rule and template mutations', async () => {
    const policyPatch = {
      require2FA: true,
      id: randomUUID(),
      projectId: f.a2.id,
      updatedById: f.other.user.id,
    };
    const policy = await scope(() =>
      app
        .get(ProjectSecurityPolicyCommandService)
        .update(f.a1.id, f.lead.user.id, policyPatch),
    );
    expect(policy).toMatchObject({
      projectId: f.a1.id,
      updatedById: f.lead.user.id,
      require2FA: true,
    });
    const rules = app.get(AutomationRulesService);
    const ruleInput = {
      name: `C3 closed ${randomUUID()}`,
      triggerType: 'user_action',
      triggerConfig: { type: 'user_action' as const, config: {} },
      actions: [],
      id: rows.rule![1].id,
      projectId: f.a2.id,
      createdBy: f.other.user.id,
    };
    const rule = await scope(() =>
      rules.createRule(f.a1.id, f.lead.user.id, ruleInput),
    );
    expect(rule.id).not.toBe(rows.rule![1].id);
    expect(rule).toMatchObject({
      projectId: f.a1.id,
      createdBy: f.lead.user.id,
    });
    const rulePatch = {
      name: 'C3 closed update',
      id: rows.rule![1].id,
      projectId: f.a2.id,
      createdBy: f.other.user.id,
    };
    const changed = await scope(() =>
      rules.updateRule(rule.id, f.lead.user.id, rulePatch),
    );
    expect(changed).toMatchObject({
      id: rule.id,
      projectId: f.a1.id,
      createdBy: f.lead.user.id,
    });
    const templatesService = app.get(WorkflowTemplateService);
    const templateInput = {
      name: `C3 closed ${randomUUID()}`,
      category: 'synthetic',
      templateDefinition: { nodes: [], connections: [] },
      id: templates[1],
      createdBy: f.other.user.id,
    };
    const template = await scope(() =>
      templatesService.createTemplate(f.lead.user.id, templateInput),
    );
    expect(template.id).not.toBe(templates[1]);
    const templatePatch = {
      name: 'C3 closed update',
      id: templates[1],
      createdBy: f.other.user.id,
    };
    const updated = await scope(() =>
      templatesService.updateTemplate(
        template.id,
        f.lead.user.id,
        templatePatch,
      ),
    );
    expect(updated).toMatchObject({
      id: template.id,
      createdBy: f.lead.user.id,
    });
  });
  it('preserves authorized board identity and refuses untyped nested column updates', async () => {
    const boards = app.get<IBoardCommand>(BOARD_COMMAND_TOKEN);
    const [before] = await f.db.query<Array<Record<string, unknown>>>(
      'SELECT * FROM boards WHERE id=$1',
      [rows.board![1].id],
    );
    const input = {
      name: `C3 ${randomUUID()}`,
      id: rows.board![1].id,
      projectId: f.a2.id,
    };
    const created = await scope(() =>
      boards.create(f.a1.id, f.lead.user.id, input),
    );
    expect(created.id).not.toBe(rows.board![1].id);
    expect(created.projectId).toBe(f.a1.id);
    const changed = await scope(() =>
      boards.update(f.a1.id, created.id, f.lead.user.id, input),
    );
    expect(changed).toMatchObject({ id: created.id, projectId: f.a1.id });
    await expect(
      scope(() =>
        boards.update(f.a1.id, created.id, f.lead.user.id, {
          columns: [{ id: rows.column![1].id, name: 'Unauthorized' }],
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const [after] = await f.db.query<Array<Record<string, unknown>>>(
      'SELECT * FROM boards WHERE id=$1',
      [rows.board![1].id],
    );
    expect(after).toEqual(before);
    trace('closed-fields:board', {
      id: created.id,
      projectId: created.projectId,
      foreignUnchanged: true,
      nested: 403,
    });
  });
  it('preserves column identity and board ownership across direct create and update', async () => {
    const columns = app.get<IBoardColumnCommand>(BOARD_COLUMN_COMMAND_TOKEN);
    const [before] = await f.db.query<Array<Record<string, unknown>>>(
      'SELECT * FROM board_columns WHERE id=$1',
      [rows.column![1].id],
    );
    const input = {
      name: 'C3 closed column',
      status: 'C3',
      statusId: rows.status![0].id,
      id: rows.column![1].id,
      boardId: rows.board![1].id,
    };
    const created = await scope(() =>
      columns.addColumn(f.a1.id, rows.board![0].id, f.lead.user.id, input),
    );
    expect(created.id).not.toBe(rows.column![1].id);
    expect(created.boardId).toBe(rows.board![0].id);
    const changed = await scope(() =>
      columns.updateColumn(
        f.a1.id,
        rows.board![0].id,
        created.id,
        f.lead.user.id,
        input,
      ),
    );
    expect(changed).toMatchObject({
      id: created.id,
      boardId: rows.board![0].id,
    });
    await expect(
      scope(() =>
        columns.updateColumn(
          f.a1.id,
          rows.board![0].id,
          created.id,
          f.lead.user.id,
          { statusId: rows.status![1].id },
        ),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const [after] = await f.db.query<Array<Record<string, unknown>>>(
      'SELECT * FROM board_columns WHERE id=$1',
      [rows.column![1].id],
    );
    expect(after).toEqual(before);
    trace('closed-fields:column', {
      id: created.id,
      boardId: created.boardId,
      foreignUnchanged: true,
      foreignStatus: 403,
    });
  });
  it('preserves sprint identity and project ownership across direct create and update', async () => {
    const sprints = app.get<ISprintCommand>(SPRINT_COMMAND_TOKEN);
    const [before] = await f.db.query<Array<Record<string, unknown>>>(
      'SELECT * FROM sprints WHERE id=$1',
      [rows.sprint![1].id],
    );
    const input = {
      name: `C3 ${randomUUID()}`,
      startDate: '2026-10-10',
      endDate: '2026-10-24',
      id: rows.sprint![1].id,
      projectId: f.a2.id,
    };
    const created = await scope(() =>
      sprints.create(f.a1.id, f.lead.user.id, input),
    );
    const changed = await scope(() =>
      sprints.update(f.a1.id, created.id, f.lead.user.id, input),
    );
    expect(created.id).not.toBe(rows.sprint![1].id);
    expect(changed).toMatchObject({ id: created.id, projectId: f.a1.id });
    const [after] = await f.db.query<Array<Record<string, unknown>>>(
      'SELECT * FROM sprints WHERE id=$1',
      [rows.sprint![1].id],
    );
    expect(after).toEqual(before);
    trace('closed-fields:sprint', {
      id: created.id,
      projectId: created.projectId,
      foreignUnchanged: true,
    });
  });
  it('preserves release identity and project ownership across direct create, update and git linkage', async () => {
    const releases = app.get<IReleaseCommand>(RELEASE_COMMAND_TOKEN);
    const [before] = await f.db.query<Array<Record<string, unknown>>>(
      'SELECT * FROM releases WHERE id=$1',
      [rows.release![1].id],
    );
    const input = {
      name: '9.8.7',
      id: rows.release![1].id,
      projectId: f.a2.id,
    };
    const created = await scope(() =>
      releases.create(f.a1.id, f.lead.user.id, input),
    );
    const linkId = await insert('issue_releases', {
      releaseId: created.id,
      issueId: f.issues[0].id,
    });
    const changed = await scope(() =>
      releases.update(f.a1.id, created.id, f.lead.user.id, input),
    );
    const linked = await scope(() =>
      releases.linkGit(f.a1.id, created.id, f.lead.user.id, {
        ...input,
        gitTagName: 'c3-synthetic',
      }),
    );
    expect(created.id).not.toBe(rows.release![1].id);
    expect(changed).toMatchObject({ id: created.id, projectId: f.a1.id });
    expect(changed.issueLinks).toHaveLength(1);
    expect(changed.issueLinks[0].id).toBe(linkId);
    expect(changed.issueLinks[0].issueId).toBe(f.issues[0].id);
    expect(changed.issueLinks[0].issue.projectId).toBe(f.a1.id);
    expect(linked).toMatchObject({
      id: created.id,
      projectId: f.a1.id,
      gitTagName: 'c3-synthetic',
    });
    const [after] = await f.db.query<Array<Record<string, unknown>>>(
      'SELECT * FROM releases WHERE id=$1',
      [rows.release![1].id],
    );
    expect(after).toEqual(before);
    trace('closed-fields:release', {
      id: created.id,
      projectId: created.projectId,
      foreignUnchanged: true,
    });
  });
  it('preserves webhook identity, project and secret during a direct metadata update', async () => {
    const [before] = await f.db.query<Array<Record<string, unknown>>>(
      'SELECT * FROM webhooks WHERE id=$1',
      [rows.webhook![1].id],
    );
    const input = {
      url: 'https://example.invalid/c3-updated',
      id: rows.webhook![1].id,
      projectId: f.a2.id,
      secret: 'unauthorized',
    };
    const changed = await scope(() =>
      app
        .get(WebhooksService)
        .update(rows.webhook![0].id, input, f.lead.user.id),
    );
    expect(changed).toMatchObject({
      id: rows.webhook![0].id,
      projectId: f.a1.id,
      secret: 'synthetic-c3',
    });
    const [after] = await f.db.query<Array<Record<string, unknown>>>(
      'SELECT * FROM webhooks WHERE id=$1',
      [rows.webhook![1].id],
    );
    expect(after).toEqual(before);
    trace('closed-fields:webhook', {
      id: changed.id,
      projectId: changed.projectId,
      foreignUnchanged: true,
    });
  });
  it('preserves taxonomy and definition identity with actual explicitly granted custom permissions', async () => {
    const roleId = await insert('roles', {
      name: `C3 closed fields ${randomUUID()}`,
      organizationId: f.a1.organizationId,
      legacyEnumValue: 'ProjectLead',
      parentRoleId: f.roleId(ProjectRole.PROJECT_LEAD),
    });
    for (const resource of ['labels', 'components', 'custom-fields']) {
      await f.db.query(
        'INSERT INTO permissions (resource,action,description) VALUES ($1,$2,$3) ON CONFLICT (resource,action) DO NOTHING',
        [resource, 'update', 'Synthetic C3 explicit custom grant'],
      );
      await f.db.query(
        'INSERT INTO role_permissions ("roleId","permissionId") SELECT $1,id FROM permissions WHERE resource=$2 AND action=$3',
        [roleId, resource, 'update'],
      );
    }
    await f.db.query(
      'UPDATE project_members SET "roleId"=$3 WHERE "projectId"=$1 AND "userId"=$2',
      [f.a1.id, f.lead.user.id, roleId],
    );
    const taxonomy = app.get(TaxonomyService),
      fields = app.get(CustomFieldsService);
    const ctx = { userId: f.lead.user.id, organizationId: f.a1.organizationId };
    try {
      for (const kind of ['label', 'component', 'definition'] as const) {
        const table =
          kind === 'definition' ? 'custom_field_definitions' : `${kind}s`;
        const [before] = await f.db.query<Array<Record<string, unknown>>>(
          `SELECT * FROM "${table}" WHERE id=$1`,
          [rows[kind]![1].id],
        );
        const input = {
          name: `C3 closed ${randomUUID()}`,
          id: rows[kind]![1].id,
          organizationId: f.b1.organizationId,
          projectId: kind === 'definition' ? f.a1.id : f.a2.id,
        };
        const changed = await scope<{ id: string; projectId: string }>(() =>
          kind === 'label'
            ? taxonomy.updateLabel(
                f.a1.id,
                rows[kind]![0].id,
                f.lead.user.id,
                input,
              )
            : kind === 'component'
              ? taxonomy.updateComponent(
                  f.a1.id,
                  rows[kind]![0].id,
                  f.lead.user.id,
                  input,
                )
              : fields.updateDefinition(ctx, rows[kind]![0].id, input),
        );
        expect(changed).toMatchObject({
          id: rows[kind]![0].id,
          projectId: f.a1.id,
        });
        const [after] = await f.db.query<Array<Record<string, unknown>>>(
          `SELECT * FROM "${table}" WHERE id=$1`,
          [rows[kind]![1].id],
        );
        expect(after).toEqual(before);
        trace(`closed-fields:${kind}`, {
          id: changed.id,
          projectId: changed.projectId,
          foreignUnchanged: true,
        });
      }
      await expect(
        scope(() =>
          fields.updateDefinition(ctx, rows.definition![0].id, {
            projectId: f.a2.id,
          }),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    } finally {
      await f.db.query(
        'UPDATE project_members SET "roleId"=$3 WHERE "projectId"=$1 AND "userId"=$2',
        [f.a1.id, f.lead.user.id, f.roleId(ProjectRole.PROJECT_LEAD)],
      );
      await f.db.query('DELETE FROM roles WHERE id=$1', [roleId]);
    }
  });
  it('authorizes direct status and transition commands and ignores caller role labels', async () => {
    const statuses = app.get(WorkflowStatusesService),
      transitions = app.get(WorkflowTransitionsService);
    const [category] = await f.db.query<Array<{ key: string }>>(
      'SELECT key FROM workflow_categories LIMIT 1',
    );
    const status = await scope(() =>
      statuses.create({
        projectId: f.a1.id,
        categoryKey: category.key,
        name: `C3 ${randomUUID()}`,
      }),
    );
    const transition = await scope(() =>
      transitions.create({
        projectId: f.a1.id,
        toStatusId: status.id,
        name: 'C3 transition',
        allowedRoles: ['QA'],
      }),
    );
    const [beforeStatus] = await f.db.query<Array<Record<string, unknown>>>(
      'SELECT * FROM workflow_statuses WHERE id=$1',
      [rows.status![1].id],
    );
    const [beforeTransition] = await f.db.query<Array<Record<string, unknown>>>(
      'SELECT * FROM workflow_transitions WHERE id=$1',
      [rows.transition![1].id],
    );
    await expect(
      scope(() =>
        statuses.update(rows.status![1].id, { name: 'Unauthorized' }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() =>
        transitions.update(rows.transition![1].id, { name: 'Unauthorized' }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() =>
        transitions.create({
          projectId: f.a1.id,
          toStatusId: rows.status![1].id,
          name: 'Unauthorized',
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const statusInput = {
      name: `C3 closed ${randomUUID()}`,
      id: rows.status![1].id,
      projectId: f.a2.id,
    };
    expect(
      await scope(() => statuses.update(status.id, statusInput)),
    ).toMatchObject({ id: status.id, projectId: f.a1.id });
    const transitionInput = {
      name: 'C3 closed transition',
      id: rows.transition![1].id,
      projectId: f.a2.id,
      toStatusId: rows.status![1].id,
    };
    expect(
      await scope(() => transitions.update(transition.id, transitionInput)),
    ).toMatchObject({
      id: transition.id,
      projectId: f.a1.id,
      toStatusId: status.id,
    });
    expect(
      (
        await scope(() =>
          transitions.isTransitionAllowed(
            f.a1.id,
            'missing',
            statusInput.name,
            'QA',
            f.issues[0],
          ),
        )
      ).allowed,
    ).toBe(false);
    try {
      await f.db.query(
        'UPDATE project_members SET "roleId"=$3 WHERE "projectId"=$1 AND "userId"=$2',
        [f.a1.id, f.lead.user.id, f.roleId(ProjectRole.QA)],
      );
      expect(
        (
          await scope(() =>
            transitions.isTransitionAllowed(
              f.a1.id,
              'missing',
              statusInput.name,
              'Guest',
              f.issues[0],
            ),
          )
        ).allowed,
      ).toBe(true);
    } finally {
      await f.db.query(
        'UPDATE project_members SET "roleId"=$3 WHERE "projectId"=$1 AND "userId"=$2',
        [f.a1.id, f.lead.user.id, f.roleId(ProjectRole.PROJECT_LEAD)],
      );
    }
    expect(
      (
        await f.db.query<Array<Record<string, unknown>>>(
          'SELECT * FROM workflow_statuses WHERE id=$1',
          [rows.status![1].id],
        )
      )[0],
    ).toEqual(beforeStatus);
    expect(
      (
        await f.db.query<Array<Record<string, unknown>>>(
          'SELECT * FROM workflow_transitions WHERE id=$1',
          [rows.transition![1].id],
        )
      )[0],
    ).toEqual(beforeTransition);
    trace('direct:status-transition', {
      statusId: status.id,
      transitionId: transition.id,
      sameOrgDenied: true,
      foreignUnchanged: true,
      spoofedQAAllowed: false,
    });
  });
  it('contains template project creation before persisting any project or membership', async () => {
    const key = `C3${randomUUID()}`;
    await expect(
      scope(() =>
        app.get(ProjectCommandService).create({
          actorUserId: f.lead.user.id,
          name: key,
          key,
          templateId: randomUUID(),
        }),
      ),
    ).rejects.toMatchObject({ status: 501 });
    expect(
      (
        await f.db.query<Array<{ n: number }>>(
          'SELECT count(*)::int n FROM projects WHERE key=$1',
          [key],
        )
      )[0].n,
    ).toBe(0);
    trace('contained:template-project-creation', {
      status: 501,
      projectRows: 0,
    });
  });
  it('checks current project authority before direct cached report reads or export', async () => {
    const ctx = {
      projectId: f.a2.id,
      userId: f.lead.user.id,
      organizationId: f.a1.organizationId,
    };
    await expect(
      scope(() =>
        app
          .get<IReportDataProvider[]>(REPORT_DATA_PROVIDER_TOKEN)
          .find((provider) => provider.reportType === ReportType.VELOCITY)!
          .fetch(ctx),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() =>
        app
          .get<IReportExporter>(REPORT_EXPORTER_TOKEN)
          .export(ReportType.VELOCITY, ReportFormat.CSV, ctx),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('creates a fresh project and its lead atomically with canonical role authority', async () => {
    const created = await scope(() =>
      app.get(ProjectCommandService).create({
        actorUserId: f.lead.user.id,
        name: 'C3 fresh ' + randomUUID(),
        key: randomUUID(),
      }),
    );
    const [member] = await f.db.query<
      Array<{ roleId: string; userId: string }>
    >('SELECT "roleId","userId" FROM project_members WHERE "projectId"=$1', [
      created.id,
    ]);
    expect(member).toEqual({
      roleId: f.roleId(ProjectRole.PROJECT_LEAD),
      userId: f.lead.user.id,
    });
    await expect(
      authorize(
        { kind: 'project', id: created.id },
        f.lead,
        'projects:settings',
      ),
    ).resolves.toBeDefined();
  });
  it('rolls back fresh creation when the designated lead is foreign, and rejects actor spoofing', async () => {
    const key = randomUUID();
    await expect(
      scope(() =>
        app.get(ProjectCommandService).create({
          actorUserId: f.lead.user.id,
          leadUserId: f.foreign.user.id,
          name: 'C3 bad lead',
          key,
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const [count] = await f.db.query<Array<{ n: number }>>(
      'SELECT count(*)::int n FROM projects WHERE key=$1',
      [key],
    );
    expect(count.n).toBe(0);
    await expect(
      scope(() =>
        app.get(ProjectCommandService).create({
          actorUserId: f.other.user.id,
          name: 'Spoof',
          key: randomUUID(),
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('rejects a revision snapshot project reassignment before save', async () => {
    const id = await insert('revisions', {
      entityType: 'Issue',
      entityId: f.issues[0].id,
      snapshot: JSON.stringify({ ...f.issues[0], projectId: f.a2.id }),
      action: 'UPDATE',
      changedBy: f.lead.user.id,
    });
    await expect(
      scope(() =>
        app
          .get(RevisionsService)
          .rollback('Issue', f.issues[0].id, id, f.lead.organization.id),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const [row] = await f.db.query<Array<{ projectId: string }>>(
      'SELECT "projectId" FROM issues WHERE id=$1',
      [f.issues[0].id],
    );
    expect(row.projectId).toBe(f.a1.id);
  });
  it('allows Session owner and audited same-tenant admin reads, while denying non-admin and foreign reads', async () => {
    const store = app.get<ISessionStore>(SESSION_STORE_TOKEN);
    await expect(
      scope(() => store.findById(sessionIds[0])),
    ).resolves.toMatchObject({ sessionId: sessionIds[0] });
    await expect(
      scope(() => store.findById(sessionIds[0]), f.other),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() => store.findById(sessionIds[2]), f.admin),
    ).resolves.toBeNull();
    await expect(
      scope(() => store.findById(sessionIds[0]), f.admin),
    ).resolves.toMatchObject({ sessionId: sessionIds[0] });
    const receipts = await f.db.query<
      Array<{ isRetained: boolean; userId: string }>
    >(
      'SELECT "isRetained","userId" FROM audit_logs WHERE "resourceId"=(SELECT id::text FROM sessions WHERE "sessionId"=$1) AND metadata->>\'requiredAudit\'=\'true\'',
      [sessionIds[0]],
    );
    expect(receipts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ isRetained: true, userId: f.admin.user.id }),
      ]),
    );
  });
  it('requires committed audit for privileged reads and rolls back mutation on actual PG INSERT refusal', async () => {
    const store = app.get<ISessionStore>(SESSION_STORE_TOKEN);
    await f.db.query('REVOKE INSERT ON audit_logs FROM zenith_c2_app');
    try {
      await expect(
        scope(() => store.findById(sessionIds[0]), f.admin),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      await expect(
        scope(
          () =>
            store.updateBySessionId(sessionIds[0], {
              status: SessionStatus.TERMINATED,
              terminatedBy: f.admin.user.id,
            }),
          f.admin,
        ),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      const [row] = await f.db.query<Array<{ status: string }>>(
        'SELECT status FROM sessions WHERE "sessionId"=$1',
        [sessionIds[0]],
      );
      expect(row.status).toBe('active');
    } finally {
      await f.db.query('GRANT INSERT ON audit_logs TO zenith_c2_app');
    }
  });
  it('audits admin mutation in the same transaction and stamps the actual actor', async () => {
    const store = app.get<ISessionStore>(SESSION_STORE_TOKEN);
    await scope(
      () =>
        store.updateBySessionId(sessionIds[0], {
          status: SessionStatus.TERMINATED,
          terminatedBy: f.admin.user.id,
        }),
      f.admin,
    );
    const [row] = await f.db.query<
      Array<{ status: string; terminatedBy: string }>
    >('SELECT status,"terminatedBy" FROM sessions WHERE "sessionId"=$1', [
      sessionIds[0],
    ]);
    expect(row).toEqual({
      status: 'terminated',
      terminatedBy: f.admin.user.id,
    });
    const [receipt] = await f.db.query<Array<{ n: number }>>(
      "SELECT count(*)::int n FROM audit_logs WHERE \"userId\"=$1 AND metadata->>'action'='session.admin.update' AND metadata->>'mode'='mutation' AND metadata->>'requiredAudit'='true'",
      [f.admin.user.id],
    );
    expect(receipt.n).toBe(1);
  });
});
