import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  CACHE_INVALIDATOR_TOKEN,
  SECURITY_STORE_TOKEN,
} from '../../cache/constants/cache.tokens';
import type {
  ICacheInvalidator,
  ISecurityStore,
} from '../../cache/interfaces/cache.interfaces';
import type { IPermissionCacheStore } from '../interfaces/rbac.interfaces';

const NAMESPACE = 'rbac:role-perms';
const DEFAULT_TTL_SECONDS = 5 * 60; // 5 minutes

/**
 * RedisPermissionCacheStore
 *
 * Cross-pod safe replacement for the in-process `Map` cache that the
 * legacy `RBACService` used to memoize resolved role permissions. Backed
 * by the cache module's segregated `ISecurityStore` / `ICacheInvalidator`
 * surface so RBAC inherits the global Redis lifecycle without owning a
 * client of its own.
 *
 * Key Layout
 * ----------
 * Every key is namespaced as `rbac:role-perms:{roleId}`. Single-key
 * invalidation goes through `del()`; bulk invalidation
 * (`invalidateAll()`) is a namespace flush via the invalidator — the
 * one operation the old `Map` could not perform safely across pods.
 *
 * Why a `null`-distinguishing sentinel is NOT needed
 * --------------------------------------------------
 * RBAC stores a resolved string-array, never `null`. A miss returns
 * `null` directly from the cache primitive and the policy service
 * recomputes on demand.
 */
@Injectable()
export class RedisPermissionCacheStore implements IPermissionCacheStore {
  constructor(
    @Inject(SECURITY_STORE_TOKEN)
    private readonly cacheStore: ISecurityStore,
    @Inject(CACHE_INVALIDATOR_TOKEN)
    private readonly invalidator: ICacheInvalidator,
  ) {}

  async get(roleId: string): Promise<readonly string[] | null> {
    const value = await this.cacheStore.get<unknown>(this.keyFor(roleId), {
      namespace: NAMESPACE,
    });
    if (value === null) return null;
    if (
      !Array.isArray(value) ||
      !value.every(
        (key: unknown) =>
          typeof key === 'string' &&
          /^[a-z][a-z0-9_-]*:[a-z][a-z0-9_-]*$/.test(key),
      )
    ) {
      throw new ServiceUnavailableException('Permission cache is invalid');
    }
    return value as string[];
  }

  async set(
    roleId: string,
    permissionKeys: readonly string[],
    ttlSeconds?: number,
  ): Promise<void> {
    const acknowledged = await this.cacheStore.set<string[]>(
      this.keyFor(roleId),
      [...permissionKeys],
      {
        namespace: NAMESPACE,
        ttl: ttlSeconds ?? DEFAULT_TTL_SECONDS,
      },
    );
    if (!acknowledged)
      throw new ServiceUnavailableException(
        'Permission cache write was not acknowledged',
      );
  }

  async invalidate(roleId: string): Promise<void> {
    await this.cacheStore.del(this.keyFor(roleId), {
      namespace: NAMESPACE,
    });
  }

  async invalidateAll(): Promise<void> {
    const flushed = await this.invalidator.flushNamespace(NAMESPACE);
    if (!flushed) {
      throw new ServiceUnavailableException(
        'Permission cache invalidation was not acknowledged',
      );
    }
  }

  private keyFor(roleId: string): string {
    return roleId;
  }
}
