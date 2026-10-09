/**
 * TenantWriteGuard — write-side SRP provider.
 *
 * Centralises the two defence-in-depth checks that previously lived
 * inside `TenantRepository`:
 *
 *   - `validateTenantOnWrite` — invoked before save/insert to reject
 *     payloads whose `organizationId` does not match the active
 *     tenant.
 *   - `validateTenantOwnership` — invoked just-in-time before
 *     remove/delete to block IDOR attempts on entities loaded outside
 *     the current tenant scope.
 *
 * DIP: depends on `ITenantContextReader` via the segregated token.
 */

import { ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import type { DeepPartial, ObjectLiteral, Repository } from 'typeorm';
import {
  ownershipPredicate,
  hasTenantOwnership,
  tenantLiteral,
  scalarOwnershipParents,
  revisionOwners,
} from './tenant-ownership';
import { TENANT_CONTEXT_READER_TOKEN } from '../constants/tenant.tokens';
import type { ITenantContextReader } from '../interfaces/tenant.interfaces';
import type { TenantAwareEntity } from '../interfaces/tenant-aware-entity.interface';

@Injectable()
export class TenantWriteGuard {
  private readonly logger = new Logger(TenantWriteGuard.name);

  constructor(
    @Inject(TENANT_CONTEXT_READER_TOKEN)
    private readonly reader: ITenantContextReader,
  ) {}

  /** Called on the mutation connection, with its transaction already open. */
  async validatePersisted<T extends ObjectLiteral>(
    repository: Repository<T>,
    input: DeepPartial<T>,
    visited = new Set<string>(),
  ): Promise<void> {
    const tenantId = this.reader.getTenantId();
    tenantLiteral(tenantId);
    if (!tenantId || this.reader.isBypassEnabled())
      throw new ForbiddenException('Tenant authority required');
    if (!repository.manager.queryRunner?.isTransactionActive)
      throw new Error('Ownership validation requires the mutation transaction');
    const metadata = repository.metadata;
    const supplied = input as Record<string, unknown>;
    const checkedObjects = new WeakSet<object>();
    const rejectSqlCallbacks = (value: unknown): void => {
      if (typeof value === 'function')
        throw new ForbiddenException('Dynamic tenant mutation denied');
      if (!value || typeof value !== 'object' || checkedObjects.has(value))
        return;
      checkedObjects.add(value);
      for (const field of Object.values(value)) rejectSqlCallbacks(field);
    };
    rejectSqlCallbacks(supplied);
    const keys = Object.fromEntries(
      metadata.primaryColumns.map((c) => [
        c.propertyName,
        supplied[c.propertyName],
      ]),
    );
    let persisted: T | null = null;
    let foreignKeys: Record<string, unknown> = {};
    if (
      Object.values(keys).every(
        (value) => value !== undefined && value !== null,
      )
    ) {
      const identity = `${metadata.tablePath}:${JSON.stringify(keys)}`;
      if (visited.has(identity)) return;
      visited.add(identity);
      const result = await repository
        .createQueryBuilder('_owner')
        .withDeleted()
        .where(keys)
        .setLock('pessimistic_write')
        .getRawAndEntities<Record<string, unknown>>();
      persisted = result.entities[0] ?? null;
      foreignKeys = Object.fromEntries(
        metadata.relations.flatMap((relation) =>
          relation.joinColumns.map((column) => [
            column.databaseName,
            result.raw[0]?.[`_owner_${column.databaseName}`],
          ]),
        ),
      );
      if (
        !persisted &&
        metadata.primaryColumns.length === 1 &&
        metadata.primaryColumns[0].isGenerated &&
        metadata.columns.some(
          (column) =>
            !column.isNullable &&
            !column.isGenerated &&
            column.default === undefined &&
            column.getEntityValue(input) === undefined,
        )
      )
        throw new ForbiddenException('Persisted mutation identity unavailable');
      if (persisted) {
        const owned = await repository
          .createQueryBuilder('_owner')
          .withDeleted()
          .where(keys)
          .andWhere(ownershipPredicate(metadata, '_owner', tenantId))
          .getExists();
        if (!owned)
          throw new ForbiddenException('Foreign persisted owner denied');
      }
    }
    const value: Record<string, unknown> = {
      ...foreignKeys,
      ...persisted,
      ...supplied,
    };
    for (const relation of metadata.relations) {
      const children = supplied[relation.propertyName];
      if (
        !children ||
        !(
          relation.isCascadeInsert ||
          relation.isCascadeUpdate ||
          relation.isCascadeRemove ||
          relation.isCascadeSoftRemove
        )
      )
        continue;
      if (!hasTenantOwnership(relation.inverseEntityMetadata))
        throw new ForbiddenException('Unscoped cascade denied');
      const childRepository = repository.manager.getRepository(
        relation.inverseEntityMetadata.target,
      );
      for (const child of Array.isArray(children) ? children : [children]) {
        if (!child || typeof child !== 'object')
          throw new ForbiddenException('Mapped cascade input required');
        await this.validatePersisted(
          childRepository,
          child as DeepPartial<ObjectLiteral>,
        );
      }
    }
    if (metadata.tableName === 'revisions') {
      const owner = revisionOwners(metadata).find(
        (owner) => owner.type === value.entityType,
      );
      if (!owner || typeof value.entityId !== 'string')
        throw new ForbiddenException('Mapped revision owner required');
      const parent = repository.manager.getRepository(owner.parent.target);
      const found = await parent
        .createQueryBuilder('_revision_parent')
        .withDeleted()
        .where({ id: value.entityId })
        .andWhere(
          ownershipPredicate(owner.parent, '_revision_parent', tenantId),
        )
        .setLock('pessimistic_write')
        .getOne();
      if (!found)
        throw new ForbiddenException(
          'Foreign or unavailable revision owner denied',
        );
      await this.validatePersisted(parent, found, visited);
      return;
    }
    if (metadata.tableName === 'organizations') {
      if (value.id !== tenantId)
        throw new ForbiddenException('Foreign organization denied');
      return;
    }
    const direct = metadata.columns.find((column) =>
      ['organizationId', 'tenantId'].includes(column.propertyName),
    );
    if (
      direct &&
      value[direct.propertyName] !== tenantId &&
      !(metadata.tableName === 'notifications' && value.organizationId == null)
    )
      throw new ForbiddenException(
        'Tenant-owned mutation requires its persisted organization',
      );
    let owners = 0;
    for (const relation of [...metadata.relations].sort((a, b) =>
      a.propertyName.localeCompare(b.propertyName),
    )) {
      if (
        !relation.isOwning ||
        relation.joinColumns.length !== 1 ||
        !hasTenantOwnership(relation.inverseEntityMetadata)
      )
        continue;
      const column = relation.joinColumns[0];
      const related = value[relation.propertyName];
      const relatedId =
        related && typeof related === 'object'
          ? (related as Record<string, unknown>)[
              column.referencedColumn?.propertyName ?? 'id'
            ]
          : undefined;
      const scalar = value[column.databaseName] ?? value[column.propertyName];
      if (
        column.propertyName !== relation.propertyName &&
        supplied[relation.propertyName] !== undefined &&
        supplied[column.propertyName] !== undefined &&
        supplied[column.propertyName] !== (related === null ? null : relatedId)
      ) {
        throw new ForbiddenException('Conflicting parent identity denied');
      }
      const id =
        supplied[relation.propertyName] !== undefined
          ? related === null
            ? null
            : relatedId
          : typeof scalar === 'object' && scalar !== null
            ? (scalar as Record<string, unknown>)[
                column.referencedColumn?.propertyName ?? 'id'
              ]
            : (scalar ?? relatedId);
      if (id === undefined || id === null) continue;
      const parent = repository.manager.getRepository(
        relation.inverseEntityMetadata.target,
      );
      const parentKey = column.referencedColumn?.propertyName;
      if (!parentKey)
        throw new ForbiddenException('Unresolved parent ownership');
      const parentQuery = parent
        .createQueryBuilder('_parent')
        .withDeleted()
        .where({ [parentKey]: id })
        .andWhere(ownershipPredicate(parent.metadata, '_parent', tenantId));
      if (parent.metadata.tableName !== 'roles')
        parentQuery.setLock('pessimistic_write');
      const found = await parentQuery.getOne();
      if (!found)
        throw new ForbiddenException('Foreign or missing parent denied');
      if (
        !(
          parent.metadata.tableName === 'roles' &&
          found.organizationId == null &&
          found.isSystemRole === true
        )
      )
        await this.validatePersisted(parent, found, visited);
      owners++;
    }
    for (const edge of scalarOwnershipParents(metadata)) {
      const id = value[edge.property];
      if (id == null) continue;
      const parent = repository.manager.getRepository(edge.parent.target);
      const scalarQuery = parent
        .createQueryBuilder('_scalar')
        .where({ id })
        .andWhere(ownershipPredicate(edge.parent, '_scalar', tenantId));
      if (parent.metadata.tableName !== 'roles')
        scalarQuery.setLock('pessimistic_write');
      const found = await scalarQuery.getOne();
      if (!found)
        throw new ForbiddenException('Foreign or missing scalar parent denied');
      if (
        !(
          parent.metadata.tableName === 'roles' &&
          found.organizationId == null &&
          found.isSystemRole === true
        )
      )
        await this.validatePersisted(parent, found, visited);
      owners++;
    }
    if (!direct && owners === 0) {
      throw new ForbiddenException('Persisted tenant parent required');
    }
  }

  /** Lock and validate the persisted population that PostgreSQL will cascade-delete. */
  async validateRemoval<T extends ObjectLiteral>(
    repository: Repository<T>,
    entity: DeepPartial<T>,
    visited = new Set<string>(),
  ): Promise<void> {
    await this.validatePersisted(repository, entity);
    const metadata = repository.metadata;
    const id = metadata.getEntityIdMap(entity);
    if (!id) throw new ForbiddenException('Complete removal identity required');
    const identity = `${metadata.tablePath}:${JSON.stringify(id)}`;
    if (visited.has(identity)) return;
    visited.add(identity);
    const edges = metadata.connection.entityMetadatas
      .flatMap((child) =>
        child.relations
          .filter(
            (relation) =>
              relation.isOwning &&
              relation.inverseEntityMetadata === metadata &&
              relation.onDelete === 'CASCADE',
          )
          .map((relation) => ({ child, relation })),
      )
      .sort((a, b) => a.child.tablePath.localeCompare(b.child.tablePath));
    for (const { child, relation } of edges) {
      const values = relation.joinColumns.map((column): unknown =>
        column.referencedColumn?.getEntityValue(entity),
      );
      if (values.some((value) => value === undefined))
        throw new ForbiddenException('Unresolved cascade identity');
      const childRepository = repository.manager.getRepository(child.target);
      const rows = await childRepository
        .createQueryBuilder('_cascade')
        .withDeleted()
        .where(
          relation.joinColumns
            .map(
              (column, index) =>
                `"_cascade".${repository.manager.connection.driver.escape(column.databaseName)} = :cascade${index}`,
            )
            .join(' AND '),
          Object.fromEntries(
            values.map((value, index) => [`cascade${index}`, value]),
          ),
        )
        .setLock('pessimistic_write')
        .getMany();
      for (const row of rows) {
        if (!hasTenantOwnership(child))
          throw new ForbiddenException('Unscoped cascade population denied');
        await this.validateRemoval(childRepository, row, visited);
      }
    }
  }

  /**
   * Reject payloads whose `organizationId` differs from the active
   * tenant context.
   *
   * Persisted ownership is checked separately on the mutation connection.
   */
  validateTenantOnWrite<T extends TenantAwareEntity>(
    entity: DeepPartial<T>,
  ): void {
    if (this.reader.isBypassEnabled())
      throw new ForbiddenException('Unbounded privilege denied');

    const currentTenantId = this.reader.getTenantId();
    if (!currentTenantId)
      throw new ForbiddenException('Tenant context required for mutation');

    const entityOrgId = (entity as TenantAwareEntity).organizationId;
    if (entityOrgId === undefined) return;

    if (entityOrgId !== currentTenantId) {
      this.logger.error(
        `Tenant violation detected! Context: ${currentTenantId}, Entity: ${entityOrgId}`,
      );
      throw new ForbiddenException(
        'Cannot write entity belonging to different organization',
      );
    }
  }

  /**
   * Just-in-time ownership check before destructive operations.
   *
   * ZERO TRUST: even if the caller obtained the entity through a
   * tenant-filtered read, we re-check ownership here because the
   * entity could have been cached, serialised across contexts, or
   * loaded under a bypass that has since been disabled.
   */
  validateTenantOwnership<T extends TenantAwareEntity>(entity: T): void {
    if (this.reader.isBypassEnabled())
      throw new ForbiddenException('Unbounded privilege denied');
    const currentTenantId = this.reader.getTenantId();
    if (!currentTenantId)
      throw new ForbiddenException('Tenant context required for mutation');

    const entityOrgId = (entity as TenantAwareEntity).organizationId;
    if (entityOrgId === undefined) {
      this.logger.debug(
        'Entity has no organizationId - skipping ownership validation',
      );
      return;
    }

    if (entityOrgId !== currentTenantId) {
      this.logger.error(
        `IDOR ATTACK BLOCKED: Attempted to delete entity ` +
          `(org: ${entityOrgId}) from context (tenant: ${currentTenantId})`,
      );
      throw new ForbiddenException(
        'Cannot delete entity belonging to different organization',
      );
    }
  }
}
