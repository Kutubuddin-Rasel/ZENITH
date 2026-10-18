import { Logger } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { AuditService } from '../../audit/services/audit.service';
import { EncryptionAuditLoggerService } from './encryption-audit-logger.service';

describe('D2 encryption audit rejection diagnostics', () => {
  it('projects all six audit persistence failures without raw error material', async () => {
    const canary = randomBytes(32).toString('base64url');
    const log = jest.fn<Promise<unknown>, [unknown]>();
    log.mockRejectedValue(
      Object.assign(new Error(canary), {
        query: canary,
        parameters: [canary],
      }),
    );
    const output: unknown[] = [];
    const spy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation((...args: unknown[]) => {
        output.push(args);
      });
    try {
      const service = new EncryptionAuditLoggerService({
        log,
      } as unknown as AuditService);
      const context = { organizationId: 'synthetic-organization' };
      service.logEncryption(true, context);
      service.logDecryption(true, context);
      service.logEncryptionFailure('encrypt', context, new Error(canary));
      service.logDecryptionFailure(context, new Error(canary));
      await service.logKeyRotationInitiated(1, 2, false, context);
      await service.logKeyRotationCompleted(
        {
          totalRecords: 1,
          processedRecords: 1,
          failedRecords: 0,
          status: 'completed',
          errors: [],
          startedAt: new Date(),
          completedAt: new Date(),
        },
        context,
      );
      expect(log).toHaveBeenCalledTimes(6);
      expect(output).toHaveLength(6);
      expect(JSON.stringify(output)).toContain('OPERATION_FAILED');
      expect(JSON.stringify({ audit: log.mock.calls, output })).not.toContain(
        canary,
      );
    } finally {
      spy.mockRestore();
    }
  });
});
