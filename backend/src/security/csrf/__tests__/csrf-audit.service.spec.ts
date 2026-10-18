import { Logger } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { AuditService } from '../../../audit/services/audit.service';
import { CsrfAuditService } from '../services/csrf-audit.service';

describe('D2 CSRF audit diagnostic boundary', () => {
  const canary = randomBytes(32).toString('base64url');
  const log = jest.fn<Promise<unknown>, [unknown]>();
  const output: unknown[] = [];
  const service = new CsrfAuditService({ log } as unknown as AuditService);
  const context = {
    reason: 'header_token_missing' as const,
    clientIp: '127.0.0.1',
    path: `/invites/${canary}/accept`,
    method: 'POST',
    hasHeaderToken: false,
    isAuthenticated: true,
  };
  beforeEach(() => {
    log.mockReset().mockResolvedValue(undefined);
    output.length = 0;
    for (const level of ['warn', 'error'] as const)
      jest
        .spyOn(Logger.prototype, level)
        .mockImplementation((...args: unknown[]) => {
          output.push(args);
        });
  });
  afterEach(() => jest.restoreAllMocks());
  it('projects a direct caller token path before audit persistence and warnings', async () => {
    await service.logFailure(context);
    expect(log.mock.calls[0][0]).toMatchObject({
      details: { path: '/invites/[REDACTED]/accept' },
    });
    expect(JSON.stringify({ audit: log.mock.calls, output })).not.toContain(
      canary,
    );
  });
  it('normalizes audit persistence rejection diagnostics without changing denial', async () => {
    log.mockRejectedValue(Object.assign(new Error(canary), { query: canary }));
    await service.logFailure(context);
    await service.logBanTriggered('127.0.0.1', 10);
    expect(log).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(output)).toContain('OPERATION_FAILED');
    expect(JSON.stringify(output)).not.toContain(canary);
  });
});
