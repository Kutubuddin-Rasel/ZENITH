import { Injectable } from '@nestjs/common';
import { IPAccessRule } from '../entities/ip-access-rule.entity';
import { AccessRuleRepository } from '../repositories/abstract/access-rule.repository';
import {
  CacheStatsSnapshot,
  IAccessRuleCache,
} from '../interfaces/access-control.interfaces';
import { CACHE_CONFIG } from '../constants/access-control.cache';
import { AccessRuleL1Cache } from './access-rule-l1-cache';

/** Admission always rereads PostgreSQL; process-local rule caches cannot authorize. */
@Injectable()
export class AccessRuleCacheService extends IAccessRuleCache {
  constructor(
    private readonly accessRuleRepo: AccessRuleRepository,
    private readonly l1: AccessRuleL1Cache,
  ) {
    super();
  }
  async getMergedRules(organizationId?: string): Promise<IPAccessRule[]> {
    const now = new Date();
    this.l1.counters.dbQueries += organizationId ? 2 : 1;
    const global = this.accessRuleRepo.findActiveForTenant(null, now);
    const lists = await Promise.all(
      organizationId
        ? [global, this.accessRuleRepo.findActiveForTenant(organizationId, now)]
        : [global],
    );
    return lists.flat().sort((a, b) => b.priority - a.priority);
  }
  async getEmergencyRules(organizationId?: string): Promise<IPAccessRule[]> {
    this.l1.counters.dbQueries++;
    return this.accessRuleRepo.findEmergencyRules(organizationId ?? null);
  }
  getStats(): CacheStatsSnapshot {
    const c = this.l1.counters;
    const l1Total = c.l1Hits + c.l1Misses;
    const l2Total = c.l2Hits + c.l2Misses;

    return {
      l1: { size: this.l1.size, maxSize: CACHE_CONFIG.L1_MAX_SIZE },
      stats: { ...c },
      hitRates: {
        l1: l1Total > 0 ? `${((c.l1Hits / l1Total) * 100).toFixed(1)}%` : '0%',
        l2: l2Total > 0 ? `${((c.l2Hits / l2Total) * 100).toFixed(1)}%` : '0%',
      },
    };
  }

  clear(): void {
    this.l1.clear();
  }
}
