import { ForbiddenException } from '@nestjs/common';
import { Brackets, NotBrackets, SelectQueryBuilder } from 'typeorm';
import type { ObjectLiteral } from 'typeorm';
import type { ITenantContextReader } from '../interfaces/tenant.interfaces';
import {
  hasTenantOwnership,
  ownershipPredicate,
  tenantLiteral,
  validateTenantPredicate,
} from './tenant-ownership';

const PUBLIC_METHODS = new Set([
  'select',
  'addSelect',
  'distinct',
  'distinctOn',
  'where',
  'andWhere',
  'orWhere',
  'whereInIds',
  'andWhereInIds',
  'orWhereInIds',
  'setParameter',
  'setParameters',
  'leftJoin',
  'innerJoin',
  'leftJoinAndSelect',
  'innerJoinAndSelect',
  'orderBy',
  'addOrderBy',
  'groupBy',
  'addGroupBy',
  'having',
  'andHaving',
  'orHaving',
  'limit',
  'offset',
  'skip',
  'take',
  'setFindOptions',
  'withDeleted',
  'setLock',
  'setOnLocked',
  'maxExecutionTime',
  'comment',
  'getMany',
  'getOne',
  'getOneOrFail',
  'getManyAndCount',
  'getCount',
  'getExists',
  'getRawMany',
  'getRawOne',
  'getRawAndEntities',
  'getQuery',
  'getSql',
  'getQueryAndParameters',
  'getParameters',
  'stream',
  'clone',
]);

/** Scope is added during SQL assembly, after all caller predicates. */
class TenantSelectQueryBuilder<
  T extends ObjectLiteral,
> extends SelectQueryBuilder<T> {
  constructor(
    source: SelectQueryBuilder<T>,
    private readonly reader: ITenantContextReader,
    private readonly tenantId: string,
    private readonly target: string,
  ) {
    super(source);
  }

  override clone(): this {
    return new TenantSelectQueryBuilder(
      this,
      this.reader,
      this.tenantId,
      this.target,
    ) as this;
  }

  // TypeORM creates a temporary builder while resolving Brackets; it never escapes.
  override createQueryBuilder(): this {
    return new SelectQueryBuilder<T>(this.connection, this.queryRunner) as this;
  }

  protected override createWhereExpression(): string {
    if (
      this.reader.getTenantId() !== this.tenantId ||
      this.reader.isBypassEnabled()
    ) {
      throw new ForbiddenException(
        'Tenant query cannot outlive or change its scope',
      );
    }
    const root = this.expressionMap.mainAlias;
    if (
      this.expressionMap.queryType !== 'select' ||
      !root?.hasMetadata ||
      root.metadata.tablePath !== this.target
    ) {
      throw new ForbiddenException(
        'Tenant builder only supports its original read target',
      );
    }
    const predicates: string[] = [];
    for (const alias of this.expressionMap.aliases) {
      const metadata = alias.hasMetadata
        ? alias.metadata
        : this.connection.entityMetadatas.find(
            (m) => m.tablePath === alias.tablePath,
          );
      if (!metadata)
        throw new ForbiddenException(
          'Unmapped joins/subqueries require a scoped adapter',
        );
      if (alias === root || hasTenantOwnership(metadata)) {
        const predicate = ownershipPredicate(
          metadata,
          alias.name,
          this.tenantId,
        );
        const key = metadata.primaryColumns[0];
        predicates.push(
          alias === root || !key
            ? `(${predicate})`
            : `("${alias.name.replace(/"/g, '""')}"."${key.databaseName.replace(/"/g, '""')}" IS NULL OR (${predicate}))`,
        );
      }
    }
    const original = super.createWhereExpression().trim();
    const caller = original.startsWith('WHERE ') ? original.slice(6) : original;
    return ` WHERE ${caller ? `(${caller}) AND ` : ''}${predicates.join(' AND ')}`;
  }
}

/** Only controlled read methods escape; manager/connection and write conversion do not. */
export function scopedQueryBuilder<T extends ObjectLiteral>(
  source: SelectQueryBuilder<T>,
  reader: ITenantContextReader,
): SelectQueryBuilder<T> {
  const tenant = reader.getTenantId();
  tenantLiteral(tenant);
  if (reader.isBypassEnabled() || !tenant)
    throw new ForbiddenException('Ordinary tenant scope required');
  const target = source.expressionMap.mainAlias?.metadata.tablePath;
  if (!target) throw new ForbiddenException('Mapped tenant target required');
  const protect = (
    builder: TenantSelectQueryBuilder<T>,
  ): SelectQueryBuilder<T> => {
    const validateExpression = (value: unknown): void => {
      for (const expression of Array.isArray(value) ? value : [value]) {
        if (
          typeof expression === 'string' &&
          /\b(?:select|union|insert|update|delete)\b|;|--|\/\*/i.test(
            expression,
          )
        )
          throw new ForbiddenException('Unrestricted SQL expression denied');
      }
    };
    const validateObject = (
      value: unknown,
      visited = new WeakSet<object>(),
    ): void => {
      if (typeof value === 'function')
        throw new ForbiddenException('Unrestricted query callbacks denied');
      if (
        !value ||
        typeof value !== 'object' ||
        value instanceof Brackets ||
        visited.has(value)
      )
        return;
      visited.add(value);
      for (const field of Object.values(value)) {
        validateObject(field, visited);
      }
    };
    const validateScope = (value: unknown): void => {
      if (!(value instanceof Brackets)) validateTenantPredicate(value, tenant);
    };
    const condition = (value: unknown): unknown => {
      if (typeof value === 'function')
        throw new ForbiddenException('Unrestricted query callbacks denied');
      if (value instanceof Brackets) {
        const factory = value.whereFactory;
        const safeFactory: typeof factory = (inner) => {
          const whereOnly = new Proxy(inner, {
            get(target, property): unknown {
              if (!['where', 'andWhere', 'orWhere'].includes(String(property)))
                throw new ForbiddenException(
                  'Only grouped predicates are available',
                );
              const method: unknown = Reflect.get(target, property);
              if (typeof method !== 'function')
                throw new ForbiddenException('Invalid grouped predicate');
              return (...args: unknown[]): unknown => {
                validateExpression(args[0]);
                args.forEach(validateScope);
                for (const argument of args) validateObject(argument);
                Reflect.apply(method, target, args.map(condition));
                return whereOnly;
              };
            },
            set(): never {
              throw new ForbiddenException('Grouped builder state is private');
            },
            defineProperty(): never {
              throw new ForbiddenException('Grouped builder state is private');
            },
            setPrototypeOf(): never {
              throw new ForbiddenException('Grouped builder state is private');
            },
            deleteProperty(): never {
              throw new ForbiddenException('Grouped builder state is private');
            },
            getOwnPropertyDescriptor(): never {
              throw new ForbiddenException('Grouped builder state is private');
            },
          });
          factory(whereOnly);
        };
        return value instanceof NotBrackets
          ? new NotBrackets(safeFactory)
          : new Brackets(safeFactory);
      }
      return value;
    };
    const facade = new Proxy(builder, {
      get(object, property): unknown {
        if (typeof property !== 'string' || !PUBLIC_METHODS.has(property)) {
          throw new ForbiddenException(
            'Unrestricted tenant builder capability denied',
          );
        }
        const method: unknown = Reflect.get(object, property);
        if (typeof method !== 'function')
          throw new ForbiddenException('Unsupported tenant builder capability');
        return (...args: unknown[]): unknown => {
          args.forEach((argument, index) => {
            if (
              !(
                index === 0 &&
                property.includes('Join') &&
                typeof argument === 'function' &&
                object.connection.hasMetadata(argument)
              )
            )
              validateObject(argument);
          });
          if (
            ['where', 'andWhere', 'orWhere', 'setParameters'].includes(property)
          )
            args.forEach(validateScope);
          if (
            property === 'setParameter' &&
            ['organizationId', 'tenantId'].includes(String(args[0]))
          )
            validateScope({ [String(args[0])]: args[1] });
          if (property === 'setFindOptions')
            validateScope((args[0] as { where?: unknown } | undefined)?.where);
          const expressions = [
            'select',
            'addSelect',
            'where',
            'andWhere',
            'orWhere',
            'having',
            'andHaving',
            'orHaving',
            'orderBy',
            'addOrderBy',
            'groupBy',
            'addGroupBy',
          ];
          if (expressions.includes(property)) {
            validateExpression(args[0]);
          }
          const safeArgs = args.map((argument, index) =>
            index === 0 &&
            property.includes('Join') &&
            typeof argument === 'function' &&
            object.connection.hasMetadata(argument)
              ? argument
              : condition(argument),
          );
          if (property === 'setFindOptions')
            safeArgs[0] = {
              ...(safeArgs[0] as object),
              relationLoadStrategy: 'join',
            };
          const value: unknown = Reflect.apply(method, object, safeArgs);
          if (value === object) return facade;
          if (value instanceof TenantSelectQueryBuilder)
            return protect(value as TenantSelectQueryBuilder<T>);
          return value;
        };
      },
      set(): boolean {
        throw new ForbiddenException('Tenant builder state is private');
      },
      defineProperty(): boolean {
        throw new ForbiddenException('Tenant builder state is private');
      },
      setPrototypeOf(): never {
        throw new ForbiddenException('Tenant builder state is private');
      },
      deleteProperty(): never {
        throw new ForbiddenException('Tenant builder state is private');
      },
      getOwnPropertyDescriptor(): never {
        throw new ForbiddenException('Tenant builder state is private');
      },
    });
    return facade;
  };
  return protect(new TenantSelectQueryBuilder(source, reader, tenant, target));
}
