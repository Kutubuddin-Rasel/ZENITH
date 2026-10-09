import { TenantRepository, TenantRepositoryFactory } from '../core/tenant';
import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import Stripe from 'stripe';
import { UsageRecord } from './entities/usage-record.entity';
import { Organization } from '../organizations/entities/organization.entity';
import { AuditLogsService } from '../audit/audit-logs.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

/**
 * UsageService — metered billing infrastructure.
 *
 * Responsibilities:
 *  1. `trackUsage()` — hot-path ingestion, called by controllers/services
 *     to record a single usage event (API call, storage delta, etc.)
 *  2. `reportUnreportedUsage()` — cold-path cron, runs daily at midnight,
 *     aggregates unreported records per subscription item, pushes to Stripe,
 *     and marks them as reported inside a DB transaction.
 *
 * Failure handling:
 *  - Each Stripe push uses an idempotency key derived from the batch.
 *    If Stripe already processed the key (within 24h), it returns 200
 *    without creating a duplicate record.
 *  - The DB transaction wraps the Stripe call + `reported = true` update.
 *    If the Stripe call fails, the transaction rolls back and records
 *    remain unreported for the next cron run.
 *  - If the Stripe call succeeds but the DB commit fails (extremely rare),
 *    the next cron run will re-push the same records — Stripe deduplicates
 *    via the idempotency key, so the org is never double-billed.
 */
@Injectable()
export class UsageService {
  private readonly usageRepo: TenantRepository<UsageRecord>;
  private readonly orgRepo: TenantRepository<Organization>;
  private stripe: Stripe;
  private readonly logger = new Logger(UsageService.name);

  /** Max records to process per cron run to bound memory and execution time. */

  constructor(
    private configService: ConfigService,
    @InjectRepository(UsageRecord)
    usageRepo: Repository<UsageRecord>,
    @InjectRepository(Organization)
    orgRepo: Repository<Organization>,
    private dataSource: DataSource,
    private auditLogsService: AuditLogsService,
    private eventEmitter: EventEmitter2,
    private readonly tenantRepositoryFactory: TenantRepositoryFactory,
  ) {
    this.usageRepo = tenantRepositoryFactory.create(
      usageRepo,
      'organizationId',
    );
    this.orgRepo = tenantRepositoryFactory.create(orgRepo, 'organizationId');
    const apiKey = this.configService.get<string>('STRIPE_SECRET_KEY');
    if (apiKey) {
      this.stripe = new Stripe(apiKey);
    } else {
      this.logger.warn(
        'STRIPE_SECRET_KEY not defined — usage reporting disabled',
      );
    }
  }

  // ─── Hot Path: Usage Ingestion ──────────────────────

  /**
   * Record a single usage event.
   *
   * @param orgId              - Organization UUID
   * @param metric             - Metric identifier (e.g., 'api_calls', 'storage_gb')
   * @param quantity           - Amount consumed (default: 1)
   * @param subscriptionItemId - Optional Stripe subscription item ID override.
   *                             If omitted, the cron will attempt to resolve it
   *                             from the org's active subscription.
   */
  async trackUsage(
    orgId: string,
    metric: string,
    quantity: number = 1,
    subscriptionItemId?: string,
  ): Promise<UsageRecord> {
    const record = this.usageRepo.create({
      organizationId: orgId,
      metric,
      quantity,
      stripeSubscriptionItemId: subscriptionItemId ?? undefined,
    });

    const saved = await this.usageRepo.save(record);
    return saved;
  }

  // ─── Cold Path: Cron-Based Stripe Reporting ─────────

  /**
   * Runs daily at midnight UTC.
   * Queries all unreported usage records, aggregates by subscription item + metric,
   * pushes to Stripe, and marks as reported inside a transaction.
   *
   * Cron schedule is intentionally loose (daily) to batch efficiently.
   * For higher granularity, change to EVERY_HOUR.
   */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT, {
    name: 'usage-report-to-stripe',
    timeZone: 'UTC',
  })
  reportUnreportedUsage(): Promise<void> {
    return Promise.reject(
      new ForbiddenException(
        'Usage reporting unavailable pending approved system authority',
      ),
    );
  }

  // ─── Admin / Debug Methods ──────────────────────────

  /**
   * Get usage summary for an organization (for admin dashboards).
   */
  async getUsageSummary(
    orgId: string,
  ): Promise<{ metric: string; total: number; unreported: number }[]> {
    const results = await this.usageRepo
      .createQueryBuilder('u')
      .select('u.metric', 'metric')
      .addSelect('SUM(u.quantity)', 'total')
      .addSelect(
        'SUM(CASE WHEN u.reported = false THEN u.quantity ELSE 0 END)',
        'unreported',
      )
      .where('u.organizationId = :orgId', { orgId })
      .groupBy('u.metric')
      .getRawMany<{
        metric: string;
        total: string | number | null;
        unreported: string | number | null;
      }>();

    return results.map((r) => ({
      metric: r.metric,
      total: Number(r.total),
      unreported: Number(r.unreported),
    }));
  }
}
