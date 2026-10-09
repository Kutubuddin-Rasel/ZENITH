import { ForbiddenException, Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import type {
  ITenantBypassController,
  ITenantContextReader,
  ITenantContextWriter,
  TenantAuditEvent as TenantAuditEventContract,
} from './interfaces/tenant.interfaces';

export const TENANT_ID_KEY = 'tenantId';
export const BYPASS_TENANT_KEY = 'bypassTenant';
export const TenantAuditEvents = {
  BYPASS_ENABLED: 'TENANT_BYPASS_ENABLED',
  BYPASS_DISABLED: 'TENANT_BYPASS_DISABLED',
} as const satisfies Record<string, TenantAuditEventContract>;
export type TenantAuditEvent = TenantAuditEventContract;

@Injectable()
export class TenantContext
  implements ITenantContextReader, ITenantContextWriter, ITenantBypassController
{
  constructor(private readonly cls: ClsService) {}

  private currentScope(): { active: boolean } | undefined {
    return this.cls.get<{ active: boolean }>('tenantLifetime');
  }

  getTenantId(): string | undefined {
    if (this.currentScope()?.active === false) return undefined;
    return this.cls.get<string>(TENANT_ID_KEY);
  }

  getActorId(): string | undefined {
    return this.currentScope()?.active === false
      ? undefined
      : this.cls.get<string>('actorId');
  }

  setTenantId(organizationId: string): void {
    if (this.currentScope()?.active === false)
      throw new ForbiddenException('Tenant scope has expired');
    const previous = this.getTenantId();
    if (previous && previous !== organizationId)
      throw new ForbiddenException('Tenant context cannot be replaced');
    this.cls.set(TENANT_ID_KEY, organizationId);
    if (!this.currentScope()) this.cls.set('tenantLifetime', { active: true });
  }

  setActorId(actorId: string): void {
    if (!this.getTenantId())
      throw new ForbiddenException('Tenant identity required');
    const previous = this.getActorId();
    if (previous && previous !== actorId)
      throw new ForbiddenException('Actor context cannot be replaced');
    this.cls.set('actorId', actorId);
  }

  closeScope(): void {
    const scope = this.currentScope();
    if (scope) scope.active = false;
  }

  scopeRevoker(): () => void {
    const scope = this.currentScope();
    return () => {
      if (scope) scope.active = false;
    };
  }

  // No approved system/emergency grants exist; CLS flags never confer authority.
  isBypassEnabled(): boolean {
    return false;
  }

  enableBypass(_reason: string, _userId: string): never {
    throw new ForbiddenException(
      'Ambient tenant bypass is unavailable; bounded authority and PostgreSQL audit are required',
    );
  }

  disableBypass(_reason: string, _userId: string): void {
    if (this.cls.isActive()) this.cls.set(BYPASS_TENANT_KEY, false);
  }

  hasTenantContext(): boolean {
    return !!this.getTenantId();
  }
}
