import { ForbiddenException } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Repository } from 'typeorm';
import type { ITenantContextReader } from '../interfaces/tenant.interfaces';
import { TenantContext } from '../tenant-context.service';
import { TenantQueryFilter } from './tenant-query.filter';
import { TenantWriteGuard } from './tenant-write.guard';
import { UnsafeManagerGate } from './unsafe-manager.gate';

describe('Tenant trust boundaries', () => {
  const tenant = '11111111-1111-4111-8111-111111111111';
  const foreign = '22222222-2222-4222-8222-222222222222';
  const reader = (id?: string): ITenantContextReader => ({
    getTenantId: () => id,
    hasTenantContext: () => !!id,
    isBypassEnabled: () => false,
  });
  const repository = {
    metadata: { columns: [] },
    manager: {},
  } as unknown as Repository<{ id: string; organizationId: string }>;

  it('refuses an ordinary read without tenant context', () => {
    expect(() =>
      new TenantQueryFilter(reader()).applyTenantFilter(
        repository,
        'organizationId',
      ),
    ).toThrow(ForbiddenException);
  });

  it('rejects an explicit foreign tenant rather than rewriting it', () => {
    expect(() =>
      new TenantQueryFilter(reader(tenant)).applyTenantFilter(
        repository,
        'organizationId',
        { where: { organizationId: foreign } },
      ),
    ).toThrow(ForbiddenException);
  });

  it('rejects a foreign branch in OR find options', () => {
    expect(() =>
      new TenantQueryFilter(reader(tenant)).applyTenantFilter(
        repository,
        'organizationId',
        { where: [{ organizationId: tenant }, { organizationId: foreign }] },
      ),
    ).toThrow(ForbiddenException);
  });

  it('retains a legitimate tenant filter', () => {
    expect(
      new TenantQueryFilter(reader(tenant)).applyTenantFilter(
        repository,
        'organizationId',
        { where: { organizationId: tenant } },
      ).where,
    ).toEqual({ organizationId: tenant });
  });

  it('refuses a write without tenant context', () => {
    expect(() =>
      new TenantWriteGuard(reader()).validateTenantOnWrite({ id: 'resource' }),
    ).toThrow(ForbiddenException);
  });

  it('does not grant a raw manager for a reason string', () => {
    expect(() =>
      new UnsafeManagerGate().getUnsafeManager(repository, 'maintenance'),
    ).toThrow(ForbiddenException);
  });

  it('does not open ambient privilege from an actor and reason', () => {
    const cls = new ClsService(new AsyncLocalStorage());
    const context = new TenantContext(cls);
    cls.run(() => {
      context.setTenantId(tenant);
      expect(() => context.enableBypass('maintenance', 'actor')).toThrow();
      expect(context.isBypassEnabled()).toBe(false);
    });
  });

  it('revokes the same lifetime object inherited by detached work', async () => {
    const cls = new ClsService(new AsyncLocalStorage());
    const context = new TenantContext(cls);
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    let child!: Promise<string | undefined>;
    await cls.runWith({}, async () => {
      context.setTenantId(tenant);
      const revoke = context.scopeRevoker();
      child = cls.runWith({ ...cls.get() }, async () => {
        await barrier;
        return context.getTenantId();
      });
      revoke();
      release();
      expect(await child).toBeUndefined();
      expect(() => context.setTenantId(tenant)).toThrow(ForbiddenException);
    });
  });

  it('rejects replacement of an authenticated tenant', () => {
    const cls = new ClsService(new AsyncLocalStorage());
    const context = new TenantContext(cls);
    cls.runWith({}, () => {
      context.setTenantId(tenant);
      expect(() => context.setTenantId(foreign)).toThrow(ForbiddenException);
      expect(context.getTenantId()).toBe(tenant);
    });
  });
});
