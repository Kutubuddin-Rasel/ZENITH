import type { EntityManager } from 'typeorm';

export const REQUIRED_AUDIT_TOKEN = Symbol('REQUIRED_AUDIT_TOKEN');

export interface RequiredAuditIntent {
  operationId: string;
  actorId: string;
  organizationId: string;
  action: string;
  resourceType:
    | 'project'
    | 'issue'
    | 'comment'
    | 'attachment'
    | 'session'
    | 'organization';
  resourceId: string;
  reason: 'authorized-export' | 'security-control' | 'tenant-maintenance';
  mode: 'read' | 'mutation';
  expiresAt: Date;
  inputDigest: string;
}

export interface RequiredAuditReceipt {
  operationId: string;
  replay: boolean;
}

/** Acceptance records attribution; it never grants cross-tenant authority. */
export interface RequiredAuditPort {
  accept(
    manager: EntityManager,
    intent: RequiredAuditIntent,
  ): Promise<RequiredAuditReceipt>;
  acceptRead(intent: RequiredAuditIntent): Promise<RequiredAuditReceipt>;
  lookup(intent: RequiredAuditIntent): Promise<RequiredAuditReceipt | null>;
}
