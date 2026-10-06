import { Injectable } from '@nestjs/common';
import {
  AccessCheckResult,
  IAccessRuleCache,
  IEmergencyAccess,
} from '../interfaces/access-control.interfaces';
import {
  AccessRuleStatus,
  AccessRuleType,
} from '../entities/ip-access-rule.entity';
import { isIPMatch } from '../utils/ip-match.util';

@Injectable()
export class EmergencyAccessService extends IEmergencyAccess {
  constructor(private readonly cache: IAccessRuleCache) {
    super();
  }

  async check(
    ipAddress: string,
    organizationId?: string,
  ): Promise<AccessCheckResult> {
    const emergencyRules = await this.cache.getEmergencyRules(organizationId);

    for (const rule of emergencyRules) {
      const now = Date.now();
      if (
        !rule.isEmergency ||
        !rule.isActive ||
        rule.status !== AccessRuleStatus.ACTIVE ||
        rule.ruleType !== AccessRuleType.WHITELIST ||
        rule.requiresApproval ||
        (rule.organizationId && rule.organizationId !== organizationId) ||
        !rule.emergencyReason?.trim() ||
        !rule.expiresAt ||
        !Number.isFinite(new Date(rule.expiresAt).getTime()) ||
        new Date(rule.expiresAt).getTime() <= now ||
        (rule.validFrom &&
          (!Number.isFinite(new Date(rule.validFrom).getTime()) ||
            new Date(rule.validFrom).getTime() > now)) ||
        (rule.validUntil &&
          (!Number.isFinite(new Date(rule.validUntil).getTime()) ||
            new Date(rule.validUntil).getTime() <= now))
      )
        continue;
      if (
        isIPMatch(
          ipAddress,
          rule.ipAddress,
          rule.ipType,
          rule.endIpAddress || undefined,
        )
      ) {
        return {
          allowed: true,
          reason: `Emergency access granted: ${rule.emergencyReason}`,
          ruleId: rule.id,
          ruleName: rule.name,
          metadata: { emergency: true, reason: rule.emergencyReason },
        };
      }
    }

    return { allowed: false, reason: 'No emergency access' };
  }
}
