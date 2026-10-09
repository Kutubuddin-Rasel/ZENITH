import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { TENANT_CONTEXT_READER_TOKEN } from '../constants/tenant.tokens';
import type { ITenantContextReader } from '../interfaces/tenant.interfaces';

@Injectable()
export class TenantRlsSessionManager {
  constructor(
    @Inject(TENANT_CONTEXT_READER_TOKEN)
    private readonly reader: ITenantContextReader,
  ) {}

  async setDbSession(manager: EntityManager): Promise<void> {
    const tenantId = this.reader.getTenantId();
    const runner = this.transactionRunner(manager);
    if (
      this.reader.isBypassEnabled() ||
      !tenantId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        tenantId,
      )
    )
      throw new ForbiddenException('A valid tenant transaction is required');
    await runner.query(
      "SELECT set_config('app.current_tenant', $1, true), set_config('app.scope_xid', pg_current_xact_id()::text, true)",
      [tenantId.toLowerCase()],
    );
  }

  async resetDbSession(manager: EntityManager): Promise<void> {
    await this.transactionRunner(manager).query(
      "SELECT set_config('app.current_tenant', '', true), set_config('app.scope_xid', '', true)",
    );
  }

  private transactionRunner(manager: EntityManager) {
    const runner = manager.queryRunner;
    if (
      !runner ||
      !runner.isTransactionActive ||
      runner.isReleased ||
      runner.manager !== manager ||
      runner.connection !== manager.connection
    )
      throw new ForbiddenException('A matching active transaction is required');
    return runner;
  }
}
