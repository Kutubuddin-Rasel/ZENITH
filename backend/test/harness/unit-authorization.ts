import { TargetAuthorizationService } from '../../src/core/auth/authorization/target-authorization.service';
import type {
  AuthorizationTarget,
  CurrentAuthorizationActor,
} from '../../src/core/auth/authorization/authorization-target';

// Post-authorization business fixtures only; security suites use the real service.
export class UnitAuthority extends TargetAuthorizationService {
  constructor() {
    super(
      {
        actor: jest.fn(),
        resolve: jest.fn(),
        membership: jest.fn(),
        invitation: jest.fn(),
        projectIdsForActor: jest.fn(),
        isWatching: jest.fn(),
      },
      {
        getTenantId: jest.fn(),
        getActorId: jest.fn(),
        hasTenantContext: jest.fn(),
        isBypassEnabled: jest.fn(),
      },
      {
        hasPermission: jest.fn(),
        hasAllPermissions: jest.fn(),
        hasAnyPermission: jest.fn(),
        resolveRolePermissions: jest.fn(),
      },
    );
  }

  override currentActor = jest.fn(
    (id?: string): Promise<CurrentAuthorizationActor> =>
      Promise.resolve({
        id: id ?? 'actor',
        organizationId: 'org-1',
        isSuperAdmin: false,
      }),
  );

  override authorize = jest.fn(
    async (
      _permission: string,
      refs: readonly AuthorizationTarget[],
      id?: string,
    ) => ({
      projectId: refs.find((ref) => ref.kind === 'project')?.id ?? 'p1',
      actor: await this.currentActor(id),
      membership: { roleId: 'lead-role', roleName: 'ProjectLead' },
    }),
  );

  override requireProjectRole = jest.fn(() => Promise.resolve());
  override authorizedProjects = jest.fn(() => Promise.resolve(['proj-1']));
  override authorizeRecipient = jest.fn(() => Promise.resolve());
  override hasCurrentWatchSubscription = jest.fn(() => Promise.resolve(true));
  override authorizeTemplate = jest.fn(() => Promise.resolve());
  override assertTenantUser = jest.fn(() => Promise.resolve());
  override authorizeInvitationMembership = jest.fn(() =>
    Promise.resolve({ roleId: 'lead-role', roleName: 'ProjectLead' }),
  );
  override authorizeActionContext = jest.fn(
    (
      permission: string,
      target: AuthorizationTarget,
      context: Record<string, unknown>,
    ) =>
      this.authorize(
        permission,
        [target],
        typeof context.userId === 'string' ? context.userId : undefined,
      ),
  );
}

export const unitAuthorityProvider = {
  provide: TargetAuthorizationService,
  useFactory: () => new UnitAuthority(),
};
