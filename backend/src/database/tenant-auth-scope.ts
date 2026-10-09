import { ForbiddenException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { TenantQueryRunner, AuthScopeKind } from './tenant-query-runner';

/** Explicit pre-tenant admission; the selector never overrides a bound tenant. */
export async function withAuthScope<T>(
  manager: EntityManager,
  kind: AuthScopeKind,
  value: string,
  operation: (transaction: EntityManager) => Promise<T>,
  auxiliary = '',
): Promise<T> {
  return manager.transaction(async (transaction) => {
    const runner = transaction.queryRunner;
    if (!(runner instanceof TenantQueryRunner))
      throw new ForbiddenException(
        'Authentication requires the runtime tenant connection',
      );
    await runner.setAuthScope(kind, value, auxiliary);
    return operation(transaction);
  });
}
