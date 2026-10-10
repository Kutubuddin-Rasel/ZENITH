import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import {
  TENANT_CONTEXT_READER_TOKEN,
  type ITenantContextReader,
  TenantRepositoryFactory,
} from '../../core/tenant';
import {
  AuditLog,
  AuditEventType,
  AuditSeverity,
  AuditStatus,
} from '../entities/audit-log.entity';
import type {
  RequiredAuditIntent,
  RequiredAuditPort,
  RequiredAuditReceipt,
} from '../interfaces/required-audit.port';

function tenantLiteral(value: string): void {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
    throw new ForbiddenException('UUID identity required');
}

const TARGETS = {
  project: 'projects',
  issue: 'issues',
  comment: 'comments',
  attachment: 'attachments',
  session: 'sessions',
  organization: 'organizations',
} as const;

@Injectable()
export class PostgresRequiredAuditAdapter implements RequiredAuditPort {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(TENANT_CONTEXT_READER_TOKEN)
    private readonly reader: ITenantContextReader,
    private readonly factory: TenantRepositoryFactory,
  ) {}

  private binding(intent: RequiredAuditIntent, reconcile = false): string {
    tenantLiteral(intent.operationId);
    tenantLiteral(intent.actorId);
    tenantLiteral(intent.organizationId);
    tenantLiteral(intent.resourceId);
    if (
      this.reader.getTenantId() !== intent.organizationId ||
      this.reader.getActorId?.() !== intent.actorId ||
      this.reader.isBypassEnabled()
    ) {
      throw new ForbiddenException(
        'Authenticated tenant actor required for audit acceptance',
      );
    }
    if (
      !['authorized-export', 'security-control', 'tenant-maintenance'].includes(
        intent.reason,
      ) ||
      !['read', 'mutation'].includes(intent.mode) ||
      !Object.hasOwn(TARGETS, intent.resourceType) ||
      !/^[a-z][a-z0-9_.-]{0,79}$/.test(intent.action) ||
      !/^[0-9a-f]{64}$/.test(intent.inputDigest) ||
      !(intent.expiresAt instanceof Date) ||
      !Number.isFinite(intent.expiresAt.getTime()) ||
      (!reconcile && intent.expiresAt.getTime() <= Date.now())
    ) {
      throw new ForbiddenException('Invalid or expired bounded audit intent');
    }
    return createHash('sha256')
      .update(
        JSON.stringify([
          intent.actorId,
          intent.organizationId,
          intent.action,
          intent.resourceType,
          intent.resourceId,
          intent.reason,
          intent.mode,
          intent.inputDigest,
        ]),
      )
      .digest('hex');
  }

  private receipt(row: AuditLog, binding: string): RequiredAuditReceipt {
    if (
      row.metadata?.requiredAudit !== true ||
      row.metadata?.binding !== binding ||
      !row.isRetained ||
      row.expiresAt !== null
    ) {
      throw new ConflictException(
        'Operation identity conflicts with its accepted intent',
      );
    }
    return { operationId: row.id, replay: true };
  }

  async accept(
    manager: EntityManager,
    intent: RequiredAuditIntent,
  ): Promise<RequiredAuditReceipt> {
    const binding = this.binding(intent);
    if (
      manager.connection !== this.dataSource ||
      !manager.queryRunner?.isTransactionActive
    ) {
      throw new ForbiddenException(
        'Required audit must use the operation transaction',
      );
    }
    // Serializes identical IDs before lookup/insert, including competing connections.
    await manager.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [intent.operationId],
    );
    const repository = manager.getRepository(AuditLog);
    const previous = await repository.findOneBy({ id: intent.operationId });
    if (previous) this.receipt(previous, binding);
    const actor: Array<{ id: string }> = await manager.query(
      'SELECT id FROM users WHERE id=$1 AND "organizationId"=$2 FOR SHARE',
      [intent.actorId, intent.organizationId],
    );
    if (actor.length !== 1)
      throw new ForbiddenException('Current tenant actor required');
    const metadata = manager.connection.entityMetadatas.find(
      (m) => m.tableName === TARGETS[intent.resourceType],
    );
    if (!metadata) throw new ForbiddenException('Mapped audit target required');
    const target = await this.factory
      .create(manager.getRepository(metadata.target), 'organizationId')
      .createQueryBuilder('_audit_target')
      .where({ id: intent.resourceId })
      .setLock(
        intent.mode === 'mutation' ? 'pessimistic_write' : 'pessimistic_read',
      )
      .getOne();
    if (!target)
      throw new ForbiddenException('Foreign or unavailable audit target');
    if (intent.expiresAt.getTime() <= Date.now())
      throw new ForbiddenException('Audit intent expired');
    if (previous) return this.receipt(previous, binding);
    await repository.insert({
      id: intent.operationId,
      organizationId: intent.organizationId,
      userId: intent.actorId,
      eventType: AuditEventType.ACCESS_GRANTED,
      severity: AuditSeverity.HIGH,
      status: AuditStatus.INFO,
      description: 'Required tenant operation authorization accepted',
      resourceType: intent.resourceType,
      resourceId: intent.resourceId,
      correlationId: intent.operationId,
      expiresAt: null,
      isRetained: true,
      metadata: {
        requiredAudit: true,
        binding,
        actorType: 'HUMAN',
        scope: 'TENANT',
        action: intent.action,
        reason: intent.reason,
        mode: intent.mode,
        decision: 'accepted',
        operationId: intent.operationId,
        lifetimeEndsAt: intent.expiresAt.toISOString(),
        classification: 'authorized-tenant-operation',
      },
    });
    return { operationId: intent.operationId, replay: false };
  }

  async acceptRead(intent: RequiredAuditIntent): Promise<RequiredAuditReceipt> {
    if (intent.mode !== 'read')
      throw new ForbiddenException('Read acceptance requires read intent');
    try {
      return await this.dataSource.transaction((manager) =>
        this.accept(manager, intent),
      );
    } catch (error) {
      if (
        error instanceof ForbiddenException ||
        error instanceof ConflictException
      )
        throw error;
      throw new ServiceUnavailableException(
        'Required audit acceptance unavailable',
      );
    }
  }

  async lookup(
    intent: RequiredAuditIntent,
  ): Promise<RequiredAuditReceipt | null> {
    const binding = this.binding(intent, true);
    try {
      const row = await this.dataSource
        .getRepository(AuditLog)
        .findOneBy({ id: intent.operationId });
      return row ? this.receipt(row, binding) : null;
    } catch (error) {
      if (
        error instanceof ForbiddenException ||
        error instanceof ConflictException
      )
        throw error;
      throw new ServiceUnavailableException(
        'Required audit reconciliation unavailable',
      );
    }
  }
}
