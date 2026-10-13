import {
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TargetAuthorizationService } from './target-authorization.service';
import type {
  AuthorizationTarget,
  CurrentAuthorizationActor,
  CurrentProjectAuthority,
  ResolvedAuthorizationTarget,
} from './authorization-target';

describe('Current persisted target authority', () => {
  const actorId = randomUUID(),
    organizationId = randomUUID(),
    a = randomUUID(),
    b = randomUUID(),
    issueId = randomUUID();
  const actor: CurrentAuthorizationActor = {
    id: actorId,
    organizationId,
    isSuperAdmin: true,
  };
  const project = { kind: 'project', id: a } as const;
  const targets = {
    projectIdsForActor: jest.fn(),
    isWatching: jest.fn(),
    actor: jest.fn<
      Promise<CurrentAuthorizationActor | null>,
      [string, string]
    >(),
    resolve: jest.fn<
      Promise<ResolvedAuthorizationTarget | null>,
      [AuthorizationTarget, string]
    >(),
    membership: jest.fn<
      Promise<CurrentProjectAuthority | null>,
      [string, string, string]
    >(),
    invitation: jest.fn(),
  };
  const tenant = {
    getActorId: jest.fn(),
    getTenantId: jest.fn(),
    isBypassEnabled: jest.fn(),
    hasTenantContext: jest.fn(),
  };
  const policy = {
    resolveRolePermissions: jest.fn(),
    hasPermission: jest.fn(),
    hasAnyPermission: jest.fn(),
    hasAllPermissions: jest.fn(),
  };
  const service = new TargetAuthorizationService(targets, tenant, policy);

  beforeEach(() => {
    jest.resetAllMocks();
    tenant.getActorId.mockReturnValue(actorId);
    tenant.getTenantId.mockReturnValue(organizationId);
    tenant.isBypassEnabled.mockReturnValue(false);
    targets.actor.mockResolvedValue(actor);
    targets.resolve.mockResolvedValue({ projectId: a, parents: [] });
    targets.membership.mockResolvedValue({
      roleId: 'current-role',
      roleName: 'ProjectLead',
    });
    policy.resolveRolePermissions.mockResolvedValue(['projects:settings']);
  });

  it('allows the current membership and exact action on the persisted project', async () => {
    await expect(
      service.authorize('projects:settings', [project], actorId),
    ).resolves.toMatchObject({ projectId: a, actor });
  });
  it('rejects an action absent from the current grant set', async () => {
    await expect(
      service.authorize('projects:delete', [project]),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('preserves the existing 5000-item board bulk limit while checking every target', async () => {
    const refs: AuthorizationTarget[] = [
      project,
      { kind: 'board', id: randomUUID() },
      ...Array.from({ length: 5000 }, () => ({
        kind: 'column' as const,
        id: randomUUID(),
      })),
    ];
    await expect(
      service.authorize('projects:settings', refs),
    ).resolves.toMatchObject({ projectId: a });
    expect(targets.resolve).toHaveBeenCalledTimes(5002);
  });
  it('does not treat a persisted super-admin label as project membership', async () => {
    targets.membership.mockResolvedValue(null);
    await expect(
      service.authorize('projects:settings', [project]),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it.each(['actor', 'tenant', 'bypass', 'supplied actor', 'inactive actor'])(
    'denies missing or conflicting %s authority',
    async (reason) => {
      if (reason === 'actor') tenant.getActorId.mockReturnValue(undefined);
      if (reason === 'tenant') tenant.getTenantId.mockReturnValue(undefined);
      if (reason === 'bypass') tenant.isBypassEnabled.mockReturnValue(true);
      if (reason === 'inactive actor') targets.actor.mockResolvedValue(null);
      await expect(
        service.authorize(
          'projects:settings',
          [project],
          reason === 'supplied actor' ? randomUUID() : actorId,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    },
  );
  it.each<{ refs: AuthorizationTarget[] }>([
    { refs: [] },
    { refs: [{ kind: 'project', id: 'invalid' }] },
  ])('rejects absent or malformed target %j', async ({ refs }) => {
    await expect(
      service.authorize('projects:settings', refs),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('rejects missing/deleted/foreign targets', async () => {
    targets.resolve.mockResolvedValue(null);
    await expect(
      service.authorize('projects:settings', [project]),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('rejects a same-project claim conflicting with the actual child parent', async () => {
    targets.resolve
      .mockResolvedValueOnce({ projectId: a, parents: [] })
      .mockResolvedValueOnce({
        projectId: b,
        parents: [{ kind: 'project', id: b }],
      });
    await expect(
      service.authorize('projects:settings', [
        project,
        { kind: 'issue', id: issueId },
      ]),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it.each(['actor', 'target', 'membership', 'grants'])(
    'sanitizes unavailable %s authority',
    async (kind) => {
      const error = new Error('private database failure');
      if (kind === 'actor') targets.actor.mockRejectedValue(error);
      if (kind === 'target') targets.resolve.mockRejectedValue(error);
      if (kind === 'membership') targets.membership.mockRejectedValue(error);
      if (kind === 'grants')
        policy.resolveRolePermissions.mockRejectedValue(error);
      await expect(
        service.authorize('projects:settings', [project]),
      ).rejects.toEqual(
        new ServiceUnavailableException('Target authority is unavailable'),
      );
    },
  );
  it('rechecks membership when a previously admitted actor is removed', async () => {
    await service.authorize('projects:settings', [project]);
    targets.membership.mockResolvedValue(null);
    await expect(
      service.authorize('projects:settings', [project]),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
