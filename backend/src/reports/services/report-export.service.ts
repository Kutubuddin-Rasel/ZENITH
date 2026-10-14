import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { TargetAuthorizationService } from '../../core/auth/authorization/target-authorization.service';
import { PassThrough } from 'stream';
import { ReportProviderRegistry } from './report-provider.registry';
import { ReportFormatterRegistry } from './report-formatter.registry';
import { ReportType, ReportFormat } from '../interfaces/reports.interfaces';
import type {
  IReportExporter,
  ReportRequestContext,
} from '../interfaces/reports.interfaces';

/**
 * The export facade (`REPORT_EXPORTER_TOKEN`).
 *
 * Collapses the four duplicated `{type} × {format}` dispatch sites — the
 * controller's `getExcelStream`/`getPdfStream` and the processor's
 * `generateExportStream` — into a single O(1) expression:
 *
 *   `formatterRegistry.get(format).render(await providerRegistry.get(type).fetch(ctx))`
 *
 * The provider fetches + shapes the canonical `ReportTable`; the formatter
 * renders it to a streaming `PassThrough`. Adding a report type or a format is
 * now a single new strategy with zero edits here (OCP).
 */
@Injectable()
export class ReportExportService implements IReportExporter {
  private readonly logger = new Logger(ReportExportService.name);

  constructor(
    private readonly providers: ReportProviderRegistry,
    private readonly formatters: ReportFormatterRegistry,
    private readonly authorization: TargetAuthorizationService,
  ) {}

  async export(
    type: ReportType,
    format: ReportFormat,
    ctx: ReportRequestContext,
  ): Promise<PassThrough> {
    await this.assertAuthority(type, ctx);
    const table = await this.providers.get(type).fetch(ctx);
    if (type === ReportType.VELOCITY || type === ReportType.BURNDOWN) {
      if (
        !Array.isArray(table.sourceSprintIds) ||
        (table.rows.length > 0 && table.sourceSprintIds.length === 0)
      )
        throw new ForbiddenException('Prepared report source is required');
    }
    if (type === ReportType.EPIC_PROGRESS) {
      if (
        !Array.isArray(table.sourceIssueIds) ||
        (table.rows.length > 0 && table.sourceIssueIds.length === 0)
      )
        throw new ForbiddenException('Prepared report source is required');
    }
    await this.assertAuthority(
      type,
      ctx,
      table.sourceSprintIds,
      table.sourceIssueIds,
    );
    const stream = this.formatters.get(format).render(table);
    this.logger.log(`Exported ${type} as ${format}`);
    return stream;
  }

  private async assertAuthority(
    type: ReportType,
    ctx: ReportRequestContext,
    sourceSprintIds: readonly string[] = [],
    sourceIssueIds: readonly string[] = [],
  ): Promise<void> {
    const refs = [
      { kind: 'project' as const, id: ctx.projectId },
      ...(ctx.sprintId ? [{ kind: 'sprint' as const, id: ctx.sprintId }] : []),
      ...sourceSprintIds.map((id) => ({ kind: 'sprint' as const, id })),
      ...sourceIssueIds.map((id) => ({
        kind: 'issue' as const,
        id,
        requireActive: true,
      })),
    ];
    const permissions = ['reports:view', 'issues:view', 'reports:export'];
    if (type === ReportType.VELOCITY || type === ReportType.BURNDOWN)
      permissions.push('sprints:view');
    for (const permission of permissions)
      await this.authorization.authorize(permission, refs, ctx.userId);
  }
}
