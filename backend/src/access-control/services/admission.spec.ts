import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AccessControlConfigService } from '../config/access-control-config.service';
import { AccessCheckerService } from './access-checker.service';
import { AccessRuleRepository } from '../repositories/abstract/access-rule.repository';
import {
  IAccessControlConfig,
  IAccessRuleCache,
  IEmergencyAccess,
  IGeoIpLookup,
  IAccessAttemptAuditor,
} from '../interfaces/access-control.interfaces';

describe('Access admission failure policy', () => {
  it('honors explicit disabled flags and rejects ambiguous configuration', () => {
    const config = new AccessControlConfigService(
      new ConfigService({
        ACCESS_CONTROL_ENABLED: 'false',
        EMERGENCY_ACCESS_ENABLED: 'false',
      }),
    );
    expect(config.isEnabled).toBe(false);
    expect(config.emergencyAccessEnabled).toBe(false);
    expect(
      () =>
        new AccessControlConfigService(
          new ConfigService({ ACCESS_CONTROL_ENABLED: 'maybe' }),
        ),
    ).toThrow('Invalid access');
    expect(
      () =>
        new AccessControlConfigService(
          new ConfigService({ ACCESS_CONTROL_DEFAULT_POLICY: 'maybe' }),
        ),
    ).toThrow('Invalid access');
  });
  it('cannot fall back to default allow when authoritative rule reads fail', async () => {
    const module = await Test.createTestingModule({
      providers: [
        AccessCheckerService,
        {
          provide: IAccessRuleCache,
          useValue: {
            getMergedRules: jest
              .fn()
              .mockRejectedValue(new Error('PG unavailable')),
          },
        },
        {
          provide: IEmergencyAccess,
          useValue: { check: jest.fn().mockResolvedValue({ allowed: false }) },
        },
        { provide: IGeoIpLookup, useValue: { lookup: jest.fn() } },
        { provide: IAccessAttemptAuditor, useValue: { record: jest.fn() } },
        {
          provide: AccessRuleRepository,
          useValue: { incrementHitCount: jest.fn() },
        },
        {
          provide: IAccessControlConfig,
          useValue: {
            isEnabled: true,
            defaultPolicy: 'allow',
            emergencyAccessEnabled: true,
          },
        },
      ],
    }).compile();
    try {
      await expect(
        module.get(AccessCheckerService).checkAccess('203.0.113.12'),
      ).rejects.toThrow('Access state unavailable');
    } finally {
      await module.close();
    }
  });
});
