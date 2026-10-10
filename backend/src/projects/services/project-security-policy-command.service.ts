import { Inject, Injectable } from '@nestjs/common';

import { SECURITY_STORE_TOKEN } from '../../cache/constants/cache.tokens';
import type { ISecurityStore } from '../../cache/interfaces/cache.interfaces';
import { TargetAuthorizationService } from '../../core/auth/authorization/target-authorization.service';
import type { ProjectSecurityPolicyView } from '../interfaces/projects.interfaces';
import { ProjectSecurityPolicyRepository } from '../../database/repositories/project-security-policy.repository';

import { ProjectSecurityPolicy } from '../entities/project-security-policy.entity';

/**
 * Patch shape accepted by `update` — narrowed projection of the
 * mutable columns on `ProjectSecurityPolicy`. Mirrors the existing
 * `UpdateProjectSecurityPolicyDto` HTTP shape so the controller can
 * forward the body without re-mapping.
 */
export interface UpdateSecurityPolicyPatch {
  require2FA?: boolean;
  requirePasswordMinLength?: number;
  requirePasswordComplexity?: boolean;
  passwordMaxAgeDays?: number;
  maxSessionTimeoutMinutes?: number;
  enforceSessionTimeout?: boolean;
  requireIPAllowlist?: boolean;
  blockedCountries?: string[];
  notifyOnPolicyViolation?: boolean;
  notifyOnAccessDenied?: boolean;
}

export type SecurityPolicyResponse = Omit<
  ProjectSecurityPolicyView,
  'id' | 'createdAt' | 'updatedAt'
> & {
  id: string | null;
  createdAt: Date | null;
  updatedAt: Date | null;
};

function defaults(projectId: string) {
  return {
    projectId,
    require2FA: false,
    requirePasswordMinLength: 8,
    requirePasswordComplexity: false,
    passwordMaxAgeDays: 0,
    maxSessionTimeoutMinutes: 480,
    enforceSessionTimeout: false,
    requireIPAllowlist: false,
    blockedCountries: [] as string[],
    notifyOnPolicyViolation: true,
    notifyOnAccessDenied: true,
  };
}

/**
 * ProjectSecurityPolicyCommandService
 *
 * Write surface for `ProjectSecurityPolicy`. Intentionally NOT bound
 * behind an ISP token — the sole consumer today is
 * `ProjectSecurityPolicyController`, which lives inside the same
 * module, so direct injection is fine.
 *
 * Why split from the query service
 * --------------------------------
 * `IProjectSecurityPolicyQuery` is exposed to external guards
 * (`auth/guards/project-security-policy.guard.ts`) and MUST stay
 * narrow (just `getPolicy` / `hasActiveRequirements`). The write
 * methods (`getOrCreate`, `update`) would expand the token surface for
 * every guard consumer without benefit. Splitting keeps both surfaces
 * single-purpose (ISP).
 *
 * Cache invalidation contract
 * ---------------------------
 * Every write MUST invalidate the same key the query service caches
 * under: `project:{projectId}:security-policy`. The query service's
 * 30-second TTL is short, but stale-on-write is unacceptable for a
 * policy that gates auth requirements.
 */
@Injectable()
export class ProjectSecurityPolicyCommandService {
  constructor(
    private readonly policyRepo: ProjectSecurityPolicyRepository,
    @Inject(SECURITY_STORE_TOKEN) private readonly cacheStore: ISecurityStore,
    private readonly authorization: TargetAuthorizationService,
  ) {}

  /**
   * Authorized reads return defaults without creating policy state.
   */
  async getOrCreate(projectId: string): Promise<SecurityPolicyResponse> {
    await this.authorization.authorize('projects:settings', [
      { kind: 'project', id: projectId },
    ]);
    const policy = await this.policyRepo.findByProject(projectId);
    return (
      policy ?? {
        ...defaults(projectId),
        id: null,
        createdAt: null,
        updatedAt: null,
        updatedById: null,
      }
    );
  }

  /**
   * Apply a patch to the project's policy. Persists the `updatedById`
   * stamp and invalidates the read-side cache.
   */
  async update(
    projectId: string,
    userId: string,
    patch: UpdateSecurityPolicyPatch,
  ): Promise<ProjectSecurityPolicy> {
    const { actor } = await this.authorization.authorize(
      'projects:settings',
      [{ kind: 'project', id: projectId }],
      userId,
    );
    const policy =
      (await this.policyRepo.findByProject(projectId)) ??
      this.policyRepo.create(defaults(projectId));

    for (const key of [
      'require2FA',
      'requirePasswordMinLength',
      'requirePasswordComplexity',
      'passwordMaxAgeDays',
      'maxSessionTimeoutMinutes',
      'enforceSessionTimeout',
      'requireIPAllowlist',
      'blockedCountries',
      'notifyOnPolicyViolation',
      'notifyOnAccessDenied',
    ] as const) {
      if (patch[key] !== undefined)
        Object.assign(policy, { [key]: patch[key] });
    }
    policy.updatedById = actor.id;

    const saved = await this.policyRepo.save(policy);

    await this.cacheStore.del(this.cacheKey(projectId));

    return saved;
  }

  private cacheKey(projectId: string): string {
    return `project:${projectId}:security-policy`;
  }
}
