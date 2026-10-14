import { ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import { TargetAuthorizationService } from '../../core/auth/authorization/target-authorization.service';
import {
  SPRINT_QUERY_TOKEN,
  SprintStatus,
  type ISprintQuery,
  type SprintView,
} from 'src/sprints';
import { CACHE_STORE_TOKEN } from 'src/cache/constants/cache.tokens';
import type { ICacheStore } from 'src/cache/interfaces/cache.interfaces';
import {
  TENANT_CONTEXT_READER_TOKEN,
  type ITenantContextReader,
} from '../../core/tenant';
import { REPORTS_READ_MODEL_TOKEN } from '../constants/reports.tokens';
import type {
  IReportsReadModel,
  ReportRequestContext,
  VelocityDataPoint,
  BurndownDataPoint,
  CumulativeFlowPoint,
  EpicProgressDataPoint,
  IssueBreakdownResult,
} from '../interfaces/reports.interfaces';

/**
 * Reports read facade (CQRS query side).
 *
 * Aggregates are recomputed so deleted or reparented sources cannot survive
 * inside a cached count. Current project, issue and report authority is checked
 * again before release. Job payloads grant no authority.
 *
 * Every aggregation is delegated to `REPORTS_READ_MODEL_TOKEN` (the
 * ClickHouse-swappable OLTP port) or `SPRINT_QUERY_TOKEN`. No entity, no raw
 * SQL, no `@InjectRepository` — the persistence boundary lives in the repo.
 *
 * Consumed by BOTH the controller's JSON read endpoints (raw domain shapes,
 * unchanged API) and the per-report data providers (which wrap these shapes
 * into the canonical `ReportTable`) — single source of truth, zero duplication.
 */
@Injectable()
export class ReportQueryService {
  private readonly logger = new Logger(ReportQueryService.name);

  constructor(
    @Inject(SPRINT_QUERY_TOKEN)
    private readonly sprints: ISprintQuery,
    @Inject(REPORTS_READ_MODEL_TOKEN)
    private readonly readModel: IReportsReadModel,
    @Inject(CACHE_STORE_TOKEN)
    private readonly cacheStore: ICacheStore,
    @Inject(TENANT_CONTEXT_READER_TOKEN)
    private readonly tenantContext: ITenantContextReader,
    private readonly authorization: TargetAuthorizationService,
  ) {}

  /**
   * Velocity across ALL completed sprints (the regression guard — never the
   * trailing-5 truncation of `SPRINT_METRICS_TOKEN`). Sprint list + names/dates
   * come from `SPRINT_QUERY_TOKEN`; the per-sprint points rollup from the
   * reports-owned read model. Sorted ascending by sprint start.
   */
  async getVelocity(
    ctx: ReportRequestContext,
  ): Promise<readonly VelocityDataPoint[]> {
    const organizationId = await this.resolveOrg(ctx);

    const sprints = await this.sprints.findAll(ctx.projectId, ctx.userId);
    const completed = sprints.filter(
      (s) => s.status === SprintStatus.COMPLETED,
    );
    // Mirror legacy: empty result is returned WITHOUT populating the cache.
    if (completed.length === 0) return [];

    const points = await this.readModel.getVelocityPoints(
      organizationId,
      completed.map((s) => s.id),
    );
    const pointsBySprint = new Map(points.map((p) => [p.sprintId, p]));

    const data: VelocityDataPoint[] = completed.map((sprint: SprintView) => {
      const agg = pointsBySprint.get(sprint.id);
      return {
        sprintId: sprint.id,
        sprintName: sprint.name,
        committedPoints: agg?.committedPoints ?? 0,
        completedPoints: agg?.completedPoints ?? 0,
        sprintStart: sprint.startDate,
        sprintEnd: sprint.endDate,
      };
    });

    const sorted = data.sort(
      (a, b) =>
        new Date(a.sprintStart).getTime() - new Date(b.sprintStart).getTime(),
    );

    await this.resolveOrg(ctx);
    await this.authorization.authorize(
      'sprints:view',
      [
        { kind: 'project', id: ctx.projectId },
        ...completed.map((s) => ({ kind: 'sprint' as const, id: s.id })),
      ],
      ctx.userId,
    );
    return sorted;
  }

  /**
   * Burndown for a specific sprint (or the active one when omitted). Pure
   * sprints-aggregate reuse — `getSprintSnapshots` already carries
   * date/total/completed/remaining. Uncached, exactly as before.
   */
  async getBurndown(
    ctx: ReportRequestContext,
  ): Promise<readonly BurndownDataPoint[]> {
    return (await this.getBurndownWithSource(ctx)).data;
  }

  async getBurndownWithSource(ctx: ReportRequestContext): Promise<{
    data: readonly BurndownDataPoint[];
    sprintId?: string;
  }> {
    await this.resolveOrg(ctx);
    let sprint: SprintView | undefined;

    if (ctx.sprintId) {
      sprint = await this.sprints.findOne(
        ctx.projectId,
        ctx.sprintId,
        ctx.userId,
      );
    } else {
      const all = await this.sprints.findAll(ctx.projectId, ctx.userId);
      sprint = all.find((s) => s.status === SprintStatus.ACTIVE);
    }

    if (!sprint) return { data: [] };

    const snapshots = await this.sprints.getSprintSnapshots(sprint.id);
    await this.resolveOrg({ ...ctx, sprintId: sprint.id });
    await this.authorization.authorize(
      'sprints:view',
      [
        { kind: 'project', id: ctx.projectId },
        { kind: 'sprint', id: sprint.id },
      ],
      ctx.userId,
    );
    return {
      sprintId: sprint.id,
      data: snapshots.map((snap) => ({
        date: snap.date,
        remainingPoints: snap.remainingPoints,
        completedPoints: snap.completedPoints,
        totalPoints: snap.totalPoints,
      })),
    };
  }

  /** Cumulative-flow points over a trailing window (default 30 days). */
  async getCumulativeFlow(
    ctx: ReportRequestContext,
  ): Promise<readonly CumulativeFlowPoint[]> {
    const days = ctx.days ?? 30;
    const organizationId = await this.resolveOrg(ctx);

    const result = await this.readModel.getCumulativeFlow(
      organizationId,
      ctx.projectId,
      days,
    );

    await this.resolveOrg(ctx);
    return result;
  }

  /** Epic roll-up with derived completion percentages. */
  async getEpicProgress(
    ctx: ReportRequestContext,
  ): Promise<readonly EpicProgressDataPoint[]> {
    const organizationId = await this.resolveOrg(ctx);

    const result = await this.readModel.getEpicProgress(
      organizationId,
      ctx.projectId,
    );

    await this.resolveOrg(ctx);
    await this.authorization.authorize(
      'issues:view',
      [
        { kind: 'project', id: ctx.projectId },
        ...result.map((epic) => ({
          kind: 'issue' as const,
          id: epic.epicId,
          requireActive: true,
        })),
      ],
      ctx.userId,
    );
    return result;
  }

  /** Type/priority/status/assignee breakdown + total. */
  async getIssueBreakdown(
    ctx: ReportRequestContext,
  ): Promise<IssueBreakdownResult> {
    const organizationId = await this.resolveOrg(ctx);

    const result = await this.readModel.getIssueBreakdown(
      organizationId,
      ctx.projectId,
    );

    await this.resolveOrg(ctx);
    return result;
  }

  // Aggregates are recomputed: cached counts cannot validate deleted/reparented source rows.
  private async resolveOrg(ctx: ReportRequestContext): Promise<string> {
    await this.authorization.authorize(
      'reports:view',
      [
        { kind: 'project', id: ctx.projectId },
        ...(ctx.sprintId
          ? [{ kind: 'sprint' as const, id: ctx.sprintId }]
          : []),
      ],
      ctx.userId,
    );
    await this.authorization.authorize(
      'issues:view',
      [{ kind: 'project', id: ctx.projectId }],
      ctx.userId,
    );
    const organizationId = this.tenantContext.getTenantId();
    if (
      !organizationId ||
      (ctx.organizationId && ctx.organizationId !== organizationId)
    )
      throw new ForbiddenException('Authenticated report tenant required');
    await this.readModel.assertProjectOwned(organizationId, ctx.projectId);
    return organizationId;
  }
}
