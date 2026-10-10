import { TargetAuthorizationService } from '../../core/auth/authorization/target-authorization.service';
import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';

import { SECURITY_STORE_TOKEN } from '../../cache/constants/cache.tokens';
import type { ISecurityStore } from '../../cache/interfaces/cache.interfaces';
import { ProjectSecurityPolicyRepository } from '../../database/repositories/project-security-policy.repository';

import { ProjectSecurityPolicy } from '../entities/project-security-policy.entity';
import type {
  IProjectSecurityPolicyQuery,
  ProjectSecurityPolicyView,
} from '../interfaces/projects.interfaces';

/**
 * Checks current authority and PostgreSQL policy on every read. Redis stores
 * acknowledged snapshots; a stale writer cannot lower the current requirements.
 */
@Injectable()
export class ProjectSecurityPolicyQueryService implements IProjectSecurityPolicyQuery {
  private static readonly CACHE_TTL_SECONDS = 30;

  constructor(
    private readonly policyRepo: ProjectSecurityPolicyRepository,
    @Inject(SECURITY_STORE_TOKEN) private readonly cacheStore: ISecurityStore,
    private readonly authorization: TargetAuthorizationService,
  ) {}

  async getPolicy(
    projectId: string,
  ): Promise<ProjectSecurityPolicyView | null> {
    await this.authorization.authorize('projects:settings', [
      { kind: 'project', id: projectId },
    ]);
    const cacheKey = this.cacheKey(projectId);
    const cached = await this.cacheStore.get<unknown>(cacheKey);
    if (
      cached !== null &&
      (!cached ||
        typeof cached !== 'object' ||
        (cached as Partial<SerializedSecurityPolicy>).projectId !== projectId)
    ) {
      throw new ServiceUnavailableException('Security policy cache is invalid');
    }
    // Recheck persistence so an overlapping stale cache writer cannot weaken policy.
    const policy = await this.policyRepo.findByProject(projectId);
    if (!policy) {
      if (cached !== null) await this.cacheStore.del(cacheKey);
      return null;
    }
    const serialized = this.toSerialized(policy);
    if (JSON.stringify(cached) !== JSON.stringify(serialized)) {
      const acknowledged = await this.cacheStore.set(cacheKey, serialized, {
        ttl: ProjectSecurityPolicyQueryService.CACHE_TTL_SECONDS,
      });
      if (!acknowledged)
        throw new ServiceUnavailableException(
          'Security policy cache write was not acknowledged',
        );
    }
    return this.toView(policy);
  }

  async hasActiveRequirements(projectId: string): Promise<boolean> {
    const policy = await this.getPolicy(projectId);
    if (!policy) {
      return false;
    }
    return (
      policy.require2FA ||
      policy.requirePasswordComplexity ||
      policy.enforceSessionTimeout ||
      policy.requireIPAllowlist ||
      policy.blockedCountries.length > 0
    );
  }

  // ---------------------------------------------------------------------------
  // Private — DTO/cache mapping
  // ---------------------------------------------------------------------------

  private cacheKey(projectId: string): string {
    return `project:${projectId}:security-policy`;
  }

  private toView(entity: ProjectSecurityPolicy): ProjectSecurityPolicyView {
    return {
      id: entity.id,
      projectId: entity.projectId,
      require2FA: entity.require2FA,
      requirePasswordMinLength: entity.requirePasswordMinLength,
      requirePasswordComplexity: entity.requirePasswordComplexity,
      passwordMaxAgeDays: entity.passwordMaxAgeDays,
      maxSessionTimeoutMinutes: entity.maxSessionTimeoutMinutes,
      enforceSessionTimeout: entity.enforceSessionTimeout,
      requireIPAllowlist: entity.requireIPAllowlist,
      blockedCountries: entity.blockedCountries ?? [],
      notifyOnPolicyViolation: entity.notifyOnPolicyViolation,
      notifyOnAccessDenied: entity.notifyOnAccessDenied,
      updatedById: entity.updatedById ?? null,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
    };
  }

  private toSerialized(
    entity: ProjectSecurityPolicy,
  ): SerializedSecurityPolicy {
    return {
      id: entity.id,
      projectId: entity.projectId,
      require2FA: entity.require2FA,
      requirePasswordMinLength: entity.requirePasswordMinLength,
      requirePasswordComplexity: entity.requirePasswordComplexity,
      passwordMaxAgeDays: entity.passwordMaxAgeDays,
      maxSessionTimeoutMinutes: entity.maxSessionTimeoutMinutes,
      enforceSessionTimeout: entity.enforceSessionTimeout,
      requireIPAllowlist: entity.requireIPAllowlist,
      blockedCountries: entity.blockedCountries ?? [],
      notifyOnPolicyViolation: entity.notifyOnPolicyViolation,
      notifyOnAccessDenied: entity.notifyOnAccessDenied,
      updatedById: entity.updatedById ?? null,
      createdAt: entity.createdAt.toISOString(),
      updatedAt: entity.updatedAt.toISOString(),
    };
  }
}

/**
 * Cache-shape projection — Date columns are stored as ISO strings.
 */
interface SerializedSecurityPolicy {
  id: string;
  projectId: string;
  require2FA: boolean;
  requirePasswordMinLength: number;
  requirePasswordComplexity: boolean;
  passwordMaxAgeDays: number;
  maxSessionTimeoutMinutes: number;
  enforceSessionTimeout: boolean;
  requireIPAllowlist: boolean;
  blockedCountries: string[];
  notifyOnPolicyViolation: boolean;
  notifyOnAccessDenied: boolean;
  updatedById: string | null;
  createdAt: string;
  updatedAt: string;
}
