import { ForbiddenException } from '@nestjs/common';
import { FindOperator, type EntityMetadata } from 'typeorm';

// These are persisted ownership edges, rather than every foreign-key reference.
const OWNER_RELATIONS = new Set([
  'project',
  'issue',
  'comment',
  'attachment',
  'sprint',
  'release',
  'board',
  'column',
  'document',
  'workflow',
  'status',
  'sourceIssue',
  'targetIssue',
  'integration',
  'webhook',
  'user',
  'definition',
  'fromStatus',
  'toStatus',
  'workflowStatus',
  'parentRole',
]);

export function tenantLiteral(tenantId: string | undefined): string {
  if (
    !tenantId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      tenantId,
    )
  ) {
    throw new ForbiddenException('Authenticated tenant context required');
  }
  return `'${tenantId}'`;
}

/** Build a predicate from actual mapped columns and parent ownership. */
export function ownershipPredicate(
  metadata: EntityMetadata,
  alias: string,
  tenantId: string,
  seen = new Set<string>(),
): string {
  const quote = (value: string): string => `"${value.replace(/"/g, '""')}"`;
  const column = (name: string): string => `${quote(alias)}.${quote(name)}`;
  const tenant = tenantLiteral(tenantId);
  if (metadata.tableName === 'organizations')
    return `${column('id')} = ${tenant}`;
  if (metadata.tableName === 'revisions') {
    const owners = revisionOwners(metadata);
    return `(${owners.map((owner) => `(${column('entityType')} = '${owner.type}' AND EXISTS (SELECT 1 FROM ${quote(owner.parent.tableName)} ${quote(`${alias}_revision`)} WHERE ${quote(`${alias}_revision`)}."id"::text = ${column('entityId')} AND (${ownershipPredicate(owner.parent, `${alias}_revision`, tenantId, seen)})))`).join(' OR ')})`;
  }
  const direct = metadata.columns.find((c) =>
    ['organizationId', 'tenantId'].includes(c.propertyName),
  );
  if (metadata.tableName === 'roles')
    return `(${column('organizationId')} = ${tenant} OR (${column('organizationId')} IS NULL AND ${column('isSystemRole')} = TRUE))`;
  if (direct && metadata.tableName !== 'notifications')
    return `${column(direct.databaseName)} = ${tenant}`;
  if (seen.has(metadata.tablePath))
    throw new ForbiddenException('Unresolved tenant ownership');
  const visited = new Set(seen).add(metadata.tablePath);
  const edges = metadata.relations.filter(
    (r) =>
      OWNER_RELATIONS.has(r.propertyName) &&
      r.isOwning &&
      r.joinColumns.length === 1,
  );
  if (!edges.length && !scalarOwnershipParents(metadata).length)
    throw new ForbiddenException('Explicit tenant ownership adapter required');
  const predicates = edges.map((relation, index) => {
    const foreignKey = relation.joinColumns[0];
    const parent = relation.inverseEntityMetadata;
    const parentAlias = `${alias}_owner_${index}`;
    const referenced = foreignKey.referencedColumn;
    if (!referenced) throw new ForbiddenException('Unresolved owner key');
    const predicate = `EXISTS (SELECT 1 FROM ${quote(parent.tableName)} ${quote(parentAlias)} WHERE ${quote(parentAlias)}.${quote(referenced.databaseName)} = ${column(foreignKey.databaseName)} AND (${ownershipPredicate(parent, parentAlias, tenantId, visited)}))`;
    return { predicate, key: column(foreignKey.databaseName) };
  });
  for (const edge of scalarOwnershipParents(metadata)) {
    const parentAlias = `${alias}_scalar_${predicates.length}`;
    // Invites persist projectId as varchar in the accepted schema.
    const parentId = `${quote(parentAlias)}."id"${['invites', 'attachment_history'].includes(metadata.tableName) && edge.column === 'projectId' ? '::text' : ''}`;
    const predicate = `EXISTS (SELECT 1 FROM ${quote(edge.parent.tableName)} ${quote(parentAlias)} WHERE ${parentId} = ${column(edge.column)} AND (${ownershipPredicate(edge.parent, parentAlias, tenantId, visited)}))`;
    predicates.push({ predicate, key: column(edge.column) });
  }
  if (direct)
    return `(${column(direct.databaseName)} = ${tenant} OR (${column(direct.databaseName)} IS NULL AND (${predicates.map((p) => p.predicate).join(' OR ')})))`;
  // An optional-parent resource needs one owner, and every supplied owner must agree.
  return `(${predicates.map((p) => p.predicate).join(' OR ')}) AND ${predicates.map((p) => `(${p.key} IS NULL OR ${p.predicate})`).join(' AND ')}`;
}

export function hasTenantOwnership(metadata: EntityMetadata): boolean {
  return (
    ['organizations', 'revisions'].includes(metadata.tableName) ||
    metadata.columns.some((c) =>
      ['organizationId', 'tenantId'].includes(c.propertyName),
    ) ||
    metadata.relations.some(
      (r) => OWNER_RELATIONS.has(r.propertyName) && r.isOwning,
    ) ||
    scalarOwnershipParents(metadata).length > 0
  );
}

// Existing scalar owner columns without a mapped relation still have a persisted parent.
export function scalarOwnershipParents(
  metadata: EntityMetadata,
): Array<{ property: string; column: string; parent: EntityMetadata }> {
  const tables = {
    userId: 'users',
    roleId: 'roles',
    projectId: 'projects',
    issueId: 'issues',
    integrationId: 'integrations',
    documentId: 'documents',
  } as const;
  const mapped = new Set(
    metadata.relations.flatMap((relation) =>
      relation.joinColumns.map((column) => column.databaseName),
    ),
  );
  return Object.entries(tables).flatMap(([property, table]) => {
    const column = metadata.columns.find(
      (column) => column.propertyName === property,
    );
    const parent = metadata.connection.entityMetadatas.find(
      (parent) => parent.tableName === table,
    );
    return column && parent && !mapped.has(column.databaseName)
      ? [{ property, column: column.databaseName, parent }]
      : [];
  });
}

export function revisionOwners(
  metadata: EntityMetadata,
): Array<{ type: string; parent: EntityMetadata }> {
  const tables = {
    Project: 'projects',
    Issue: 'issues',
    Sprint: 'sprints',
    Board: 'boards',
    Release: 'releases',
    Label: 'labels',
    Component: 'components',
  };
  return Object.entries(tables).flatMap(([type, table]) => {
    const parent = metadata.connection.entityMetadatas.find(
      (parent) => parent.tableName === table,
    );
    return parent ? [{ type, parent }] : [];
  });
}

/** Explicit tenant predicates cannot contradict the authenticated scope. */
export function validateTenantPredicate(
  value: unknown,
  tenant: string,
  seen = new WeakSet<object>(),
): void {
  if (
    typeof value === 'function' ||
    (value instanceof FindOperator && value.type === 'raw')
  )
    throw new ForbiddenException('Unrestricted tenant predicate denied');
  if (
    !value ||
    typeof value !== 'object' ||
    value instanceof Date ||
    seen.has(value)
  )
    return;
  seen.add(value);
  for (const [key, field] of Object.entries(value)) {
    if (['organizationId', 'tenantId'].includes(key) && field !== undefined) {
      const requested: unknown =
        field instanceof FindOperator && ['equal', 'in'].includes(field.type)
          ? field.value
          : field;
      if (
        !(Array.isArray(requested)
          ? requested.length > 0 && requested.every((id) => id === tenant)
          : requested === tenant)
      )
        throw new ForbiddenException('Explicit foreign tenant denied');
    }
    validateTenantPredicate(field, tenant, seen);
  }
}
