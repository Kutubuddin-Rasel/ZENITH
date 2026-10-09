import { ForbiddenException } from '@nestjs/common';
import { AuditService } from '../../audit/services/audit.service';
import { SessionType } from '../entities/session.entity';
import { SessionAuditorService } from './session-auditor.service';
import type { ITenantContextReader } from '../../core/tenant';

describe('Session audit organization ownership', () => {
  const getTenantId = jest.fn();
  const isBypassEnabled = jest.fn();
  const reader: ITenantContextReader = {
    getTenantId,
    hasTenantContext: jest.fn(),
    isBypassEnabled,
  };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  const service = new SessionAuditorService(
    audit as unknown as AuditService,
    reader,
  );
  beforeEach(() => {
    jest.clearAllMocks();
    getTenantId.mockReturnValue('tenant-A');
    isBypassEnabled.mockReturnValue(false);
  });
  it('uses the bound tenant even when the supplied creation organization differs', async () => {
    await service.sessionCreated({
      sessionId: 'session',
      userId: 'user',
      organizationId: 'foreign',
      sessionType: SessionType.WEB,
      isRememberMe: false,
      deviceInfo: {
        deviceId: 'device',
        isMobile: false,
        isTablet: false,
        isDesktop: true,
      },
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'tenant-A' }),
    );
  });
  it('rejects missing tenant before writing a receipt', async () => {
    getTenantId.mockReturnValue(undefined);
    await expect(
      service.sessionLocked({
        sessionId: 'session',
        userId: 'user',
        lockedBy: 'actor',
        reason: 'test',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(audit.log).not.toHaveBeenCalled();
  });
  it('rejects bypass before writing a receipt', async () => {
    isBypassEnabled.mockReturnValue(true);
    await expect(
      service.sessionLocked({
        sessionId: 'session',
        userId: 'user',
        lockedBy: 'actor',
        reason: 'test',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(audit.log).not.toHaveBeenCalled();
  });
});
