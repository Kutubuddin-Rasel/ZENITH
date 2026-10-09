/**
 * TenantRepository — thin composition adapter (SOLID Refactor Step 2).
 *
 * The behaviour previously implemented inline in this 517-LOC class
 * has been decomposed into four focused, singleton providers:
 *
 *   - `TenantQueryFilter`         — read-side predicate merging
 *   - `TenantWriteGuard`          — IDOR / cross-tenant write checks
 *   - `TenantRlsSessionManager`   — Postgres RLS session orchestration
 *   - `UnsafeManagerGate`         — friction-based escape hatch
 *
 * This class now exists solely to preserve the public method surface
 * (`find`, `findOne`, `save`, `remove`, `createQueryBuilder`,
 * `setDbSession`, `getUnsafeManager`, …) so the 32 existing consumers
 * remain compilable. New code should compose the focused providers
 * directly via the segregated tokens — Step 3 will migrate consumers.
 *
 * Instances are produced by `TenantRepositoryFactory`, which injects
 * the four providers and forwards them down here.
 */

import type {
  DeepPartial,
  EntityManager,
  EntityTarget,
  FindManyOptions,
  FindOneOptions,
  FindOptionsWhere,
  Repository,
  SaveOptions,
  SelectQueryBuilder,
  UpdateResult,
  DeleteResult,
} from 'typeorm';
import {
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { In } from 'typeorm';
import { createHash } from 'node:crypto';
import type { RequiredAuditIntent, RequiredAuditPort } from '../../audit';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import type { TenantQueryFilter } from './repository/tenant-query.filter';
import type { TenantWriteGuard } from './repository/tenant-write.guard';
import type { TenantRlsSessionManager } from './repository/tenant-rls-session.manager';
import type { UnsafeManagerGate } from './repository/unsafe-manager.gate';

import type { TenantAwareEntity } from './interfaces/tenant-aware-entity.interface';

// Re-export the entity contracts at their legacy import path so that
// existing consumers (`import { TenantAwareEntity } from '...repository'`)
// continue to resolve. Step 3 may migrate them to the interfaces folder.
export type {
  SoftDeletableEntity,
  TenantAwareEntity,
} from './interfaces/tenant-aware-entity.interface';

/**
 * Provider bundle handed to {@link TenantRepository} by the factory.
 *
 * Bundled to keep the constructor signature small even as the SRP
 * decomposition grows.
 */
export interface TenantRepositoryProviders {
  readonly queryFilter: TenantQueryFilter;
  readonly writeGuard: TenantWriteGuard;
  readonly rlsSessionManager: TenantRlsSessionManager;
  readonly unsafeManagerGate: UnsafeManagerGate;
}

export class TenantRepository<T extends TenantAwareEntity> {
  constructor(
    private readonly repository: Repository<T>,
    private readonly providers: TenantRepositoryProviders,
    private readonly tenantField: keyof T | string,
  ) {}

  // ============================================================
  // READ OPERATIONS — delegated to TenantQueryFilter
  // ============================================================

  private read(options?: FindManyOptions<T>): SelectQueryBuilder<T> {
    this.providers.queryFilter.validateTenantInput(options?.where);
    return this.createQueryBuilder(
      '_tenant',
      options?.withDeleted,
    ).setFindOptions(options ?? {});
  }

  async find(options?: FindManyOptions<T>): Promise<T[]> {
    return this.read(options).getMany();
  }
  async findOne(options: FindOneOptions<T>): Promise<T | null> {
    return this.read({ ...options, take: 1 }).getOne();
  }
  async findOneOrFail(options: FindOneOptions<T>): Promise<T> {
    return this.read({ ...options, take: 1 }).getOneOrFail();
  }
  async findOneBy(where: FindOptionsWhere<T>): Promise<T | null> {
    return this.findOne({ where });
  }
  async findBy(where: FindOptionsWhere<T>): Promise<T[]> {
    return this.find({ where });
  }
  async findAndCount(options?: FindManyOptions<T>): Promise<[T[], number]> {
    return this.read(options).getManyAndCount();
  }
  async count(options?: FindManyOptions<T>): Promise<number> {
    return this.read(options).getCount();
  }
  async exists(options: FindManyOptions<T>): Promise<boolean> {
    return this.read(options).getExists();
  }

  createQueryBuilder(
    alias: string,
    includeDeleted = false,
  ): SelectQueryBuilder<T> {
    return this.providers.queryFilter.createQueryBuilder(
      this.repository,
      this.tenantField,
      alias,
      includeDeleted,
    );
  }

  // ============================================================
  // WRITE OPERATIONS — delegated to TenantWriteGuard
  // ============================================================

  async transaction<R>(
    work: (repository: TenantRepository<T>) => Promise<R>,
  ): Promise<R> {
    this.providers.queryFilter.getCurrentTenantId();
    try {
      if (this.repository.manager.queryRunner?.isTransactionActive)
        return await work(this);
      return await this.repository.manager.transaction(async (manager) =>
        work(
          new TenantRepository(
            manager.getRepository<T>(this.repository.target),
            this.providers,
            this.tenantField,
          ),
        ),
      );
    } catch (error: unknown) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        (String(error.code) === '23503' ||
          (String(error.code) === '23505' &&
            'constraint' in error &&
            /^PK_/.test(String(error.constraint))))
      )
        throw new ForbiddenException('Database tenant ownership refused');
      throw error;
    }
  }

  forEntity<E extends TenantAwareEntity>(
    target: EntityTarget<E>,
  ): TenantRepository<E> {
    this.providers.queryFilter.getCurrentTenantId();
    if (!this.repository.manager.queryRunner?.isTransactionActive)
      throw new ForbiddenException(
        'Related repositories require the active operation transaction',
      );
    return new TenantRepository(
      this.repository.manager.getRepository(target),
      this.providers,
      'organizationId',
    );
  }

  private auditTarget(
    intent: RequiredAuditIntent,
    mode: 'read' | 'mutation',
  ): void {
    if (
      intent.mode !== mode ||
      this.repository.metadata.tableName !== `${intent.resourceType}s`
    ) {
      throw new ForbiddenException(
        'Audit intent must bind the repository operation',
      );
    }
  }

  async findOneWithRequiredAudit(
    intent: RequiredAuditIntent,
    audit: RequiredAuditPort,
  ): Promise<T | null> {
    this.auditTarget(intent, 'read');
    await audit.acceptRead(intent);
    if (intent.expiresAt.getTime() <= Date.now())
      throw new ForbiddenException('Accepted read lifetime expired');
    return this.findOneBy({
      id: intent.resourceId,
    } as unknown as FindOptionsWhere<T>);
  }

  async saveWithRequiredAudit<E extends DeepPartial<T>>(
    entity: E,
    intent: RequiredAuditIntent,
    audit: RequiredAuditPort,
  ): Promise<T> {
    this.auditTarget(intent, 'mutation');
    const canonical = (input: unknown): unknown => {
      if (input instanceof Date) return input.toISOString();
      if (Array.isArray(input)) return input.map(canonical);
      if (input && typeof input === 'object')
        return Object.fromEntries(
          Object.entries(input)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, value]) => [key, canonical(value)]),
        );
      if (typeof input === 'function')
        throw new ForbiddenException('Dynamic audited mutation denied');
      return input;
    };
    const digest = createHash('sha256')
      .update(JSON.stringify(canonical(entity)))
      .digest('hex');
    if (
      (entity as Record<string, unknown>).id !== intent.resourceId ||
      digest !== intent.inputDigest
    ) {
      throw new ConflictException(
        'Mutation differs from its bounded audit intent',
      );
    }
    try {
      const existing = await audit.lookup(intent);
      if (existing)
        return this.findOneOrFail({
          where: { id: intent.resourceId } as unknown as FindOptionsWhere<T>,
        });
      return await this.transaction(async (scoped) => {
        const receipt = await audit.accept(scoped.repository.manager, intent);
        if (receipt.replay)
          return scoped.findOneOrFail({
            where: { id: intent.resourceId } as unknown as FindOptionsWhere<T>,
          });
        if (intent.expiresAt.getTime() <= Date.now())
          throw new ForbiddenException('Mutation lifetime expired');
        return scoped.save(structuredClone(entity));
      });
    } catch (error) {
      if (
        error instanceof ForbiddenException ||
        error instanceof ConflictException
      )
        throw error;
      throw new ServiceUnavailableException(
        'Required mutation outcome unavailable; reconcile operation identity before retry',
      );
    }
  }

  async save<E extends DeepPartial<T>>(
    entity: E,
    options?: SaveOptions,
  ): Promise<T>;
  async save<E extends DeepPartial<T>>(
    entities: E[],
    options?: SaveOptions,
  ): Promise<T[]>;
  async save<E extends DeepPartial<T>>(
    input: E | E[],
    options?: SaveOptions,
  ): Promise<T | T[]> {
    return this.transaction(async (scoped) => {
      const entities = Array.isArray(input) ? input : [input];
      for (const entity of entities) {
        await this.providers.writeGuard.validatePersisted(
          scoped.repository,
          entity,
        );
      }
      return Array.isArray(input)
        ? scoped.repository.save(input, options)
        : scoped.repository.save(input, options);
    });
  }

  async insert(entity: DeepPartial<T>): Promise<T>;
  async insert(entity: DeepPartial<T>[]): Promise<T[]>;
  async insert(entity: DeepPartial<T> | DeepPartial<T>[]): Promise<T | T[]> {
    return this.transaction(async (scoped) => {
      for (const value of Array.isArray(entity) ? entity : [entity])
        await this.providers.writeGuard.validatePersisted(
          scoped.repository,
          value,
        );
      const result = await scoped.repository.insert(entity as never);
      return Array.isArray(entity)
        ? (result.generatedMaps as T[])
        : (result.generatedMaps[0] as T);
    });
  }

  async upsert(
    entity: QueryDeepPartialEntity<T>,
    conflictPaths: string[],
  ): Promise<void> {
    if (
      !conflictPaths.length ||
      conflictPaths.some(
        (key) => !this.repository.metadata.findColumnWithPropertyName(key),
      )
    ) {
      throw new ForbiddenException('Mapped upsert identity required');
    }
    await this.transaction(async (scoped) => {
      const values = entity as Record<string, unknown>;
      const criteria = Object.fromEntries(
        conflictPaths.map((key) => [key, values[key]]),
      );
      if (
        Object.values(criteria).some(
          (value) => value === undefined || typeof value === 'function',
        )
      ) {
        throw new ForbiddenException(
          'Complete stable upsert identity required',
        );
      }
      // Serialize the unique slot, including an absent row, before checking ownership.
      const identity = JSON.stringify([
        this.repository.metadata.tablePath,
        criteria,
      ]);
      await scoped.repository.manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [identity],
      );
      const previous = await scoped.repository.findOneBy(
        criteria as FindOptionsWhere<T>,
      );
      await this.providers.writeGuard.validatePersisted(scoped.repository, {
        ...previous,
        ...entity,
      } as DeepPartial<T>);
      await scoped.repository.upsert(entity, conflictPaths);
    });
  }

  async remove(entity: T): Promise<T>;
  async remove(entities: T[]): Promise<T[]>;
  async remove(input: T | T[]): Promise<T | T[]> {
    return this.transaction(async (scoped) => {
      for (const entity of Array.isArray(input) ? input : [input]) {
        await this.providers.writeGuard.validateRemoval(
          scoped.repository,
          entity,
        );
      }
      return Array.isArray(input)
        ? scoped.repository.remove(input)
        : scoped.repository.remove(input);
    });
  }

  private criteria(
    input: string | string[] | FindOptionsWhere<T>,
  ): FindOptionsWhere<T> {
    return typeof input === 'string'
      ? ({ id: input } as unknown as FindOptionsWhere<T>)
      : Array.isArray(input)
        ? ({ id: In(input) } as unknown as FindOptionsWhere<T>)
        : input;
  }

  private mutationIdentity(
    criteria: FindOptionsWhere<T>,
  ): FindOptionsWhere<T> | null {
    const metadata = this.repository.metadata;
    const groups = [
      metadata.primaryColumns,
      ...metadata.uniques.map((unique) => unique.columns),
      ...metadata.indices
        .filter((index) => index.isUnique)
        .map((index) => index.columns),
    ];
    const columns = groups.find(
      (group) =>
        group.length &&
        group.every((column) => criteria[column.propertyName] !== undefined),
    );
    return columns
      ? (Object.fromEntries(
          columns.map((column) => [
            column.propertyName,
            criteria[column.propertyName],
          ]),
        ) as FindOptionsWhere<T>)
      : null;
  }

  async update(
    input: string | string[] | FindOptionsWhere<T>,
    patch: QueryDeepPartialEntity<T>,
  ): Promise<UpdateResult> {
    return this.transaction(async (scoped) => {
      this.providers.queryFilter.validateTenantInput(patch);
      this.providers.queryFilter.validateTenantInput(this.criteria(input));
      const rows = await scoped.repository
        .createQueryBuilder('_mutation')
        .withDeleted()
        .where(this.criteria(input))
        .setLock('pessimistic_write')
        .getMany();
      for (const row of rows)
        await this.providers.writeGuard.validatePersisted(scoped.repository, {
          ...row,
          ...patch,
        } as DeepPartial<T>);
      if (!rows.length) {
        const identity = scoped.mutationIdentity(this.criteria(input));
        if (!identity) return { affected: 0, raw: [], generatedMaps: [] };
        const visible = await scoped.findOneBy(identity);
        if (visible) {
          await this.providers.writeGuard.validatePersisted(
            scoped.repository,
            visible,
          );
          return { affected: 0, raw: [], generatedMaps: [] };
        }
        throw new ForbiddenException('Mutation target unavailable');
      }
      return scoped.repository.update(
        rows.map((row) =>
          scoped.repository.metadata.getEntityIdMap(row),
        ) as never,
        patch,
      );
    });
  }

  async delete(
    input: string | string[] | FindOptionsWhere<T>,
  ): Promise<DeleteResult> {
    return this.transaction(async (scoped) => {
      this.providers.queryFilter.validateTenantInput(this.criteria(input));
      const rows = await scoped.repository
        .createQueryBuilder('_mutation')
        .withDeleted()
        .where(this.criteria(input))
        .setLock('pessimistic_write')
        .getMany();
      for (const row of rows)
        await this.providers.writeGuard.validateRemoval(scoped.repository, row);
      if (!rows.length) {
        if (!scoped.mutationIdentity(this.criteria(input)))
          return { affected: 0, raw: [] };
        throw new ForbiddenException('Mutation target unavailable');
      }
      return scoped.repository.delete(
        rows.map((row) =>
          scoped.repository.metadata.getEntityIdMap(row),
        ) as never,
      );
    });
  }

  async softRemove(entity: T): Promise<T> {
    return this.transaction(async (scoped) => {
      await this.providers.writeGuard.validatePersisted(
        scoped.repository,
        entity,
      );
      return scoped.repository.softRemove(entity);
    });
  }

  async restore(id: string): Promise<void> {
    await this.transaction(async (scoped) => {
      const entity = await scoped.repository.findOne({
        where: { id } as unknown as FindOptionsWhere<T>,
        withDeleted: true,
      });
      if (!entity) return;
      await this.providers.writeGuard.validatePersisted(
        scoped.repository,
        entity,
      );
      await scoped.repository.restore(id);
    });
  }

  query(_sql: string, _parameters?: unknown[]): never {
    throw new ForbiddenException(
      'Raw tenant SQL requires a bounded ownership adapter',
    );
  }

  // ============================================================
  // PASSTHROUGH — entity construction & metadata
  // ============================================================

  create(entityLike: DeepPartial<T>): T;
  create(entityLikes: DeepPartial<T>[]): T[];
  create(entityLikeOrLikes: DeepPartial<T> | DeepPartial<T>[]): T | T[] {
    if (Array.isArray(entityLikeOrLikes)) {
      return this.repository.create(entityLikeOrLikes);
    }
    return this.repository.create(entityLikeOrLikes);
  }

  get metadata(): never {
    throw new ForbiddenException('Raw tenant metadata capability denied');
  }

  // ============================================================
  // RLS — delegated to TenantRlsSessionManager
  // ============================================================

  async setDbSession(manager: EntityManager): Promise<void> {
    return this.providers.rlsSessionManager.setDbSession(manager);
  }

  async resetDbSession(manager: EntityManager): Promise<void> {
    return this.providers.rlsSessionManager.resetDbSession(manager);
  }

  // ============================================================
  // UNSAFE ESCAPE HATCH — delegated to UnsafeManagerGate
  // ============================================================

  getUnsafeManager(reason: string): EntityManager {
    return this.providers.unsafeManagerGate.getUnsafeManager(
      this.repository,
      reason,
    );
  }
}
