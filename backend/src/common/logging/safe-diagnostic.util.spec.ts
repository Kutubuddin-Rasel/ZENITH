import { safeDiagnostic, safePublicMessage } from './safe-diagnostic.util';
import { safeRequestUrl } from './sensitive-request.util';
import { randomBytes } from 'crypto';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job } from 'bullmq';
import { SecurityAlertProcessor } from '../../audit/security-alerts/security-alerts.processor';
import type { SecurityAlertJobPayload } from '../../audit/security-alerts/security-alerts.constants';

describe('D2 diagnostic allowlists', () => {
  const canary = randomBytes(32).toString('base64url');
  it('drops arbitrary nested error objects and unexpected error codes', () => {
    expect(
      safeDiagnostic({
        message: canary,
        code: canary,
        cause: { secret: canary },
        status: 503,
      }),
    ).toEqual({ code: 'OPERATION_FAILED', status: 503 });
    expect(safeDiagnostic({ code: '23505', status: 200 })).toEqual({
      code: '23505',
    });
    expect(safePublicMessage(canary, 'Bad Request')).toBe('Bad Request');
  });
  it.each([
    `/users/verify-email/${canary}`,
    `/invites/${canary}/accept`,
    `/auth/2fa/recovery?token=${canary}`,
    `/api/integrations?access_token=${canary}`,
    `/projects?page=2&arbitrary=${canary}`,
    `/billing/webhook/stripe?code=${canary}`,
    `https://name:${canary}@example.invalid/provider/${canary}`,
    `//example.invalid/${canary}`,
  ])('protects secret-bearing URL case %#', (url) => {
    expect(safeRequestUrl(url).includes(canary)).toBe(false);
  });
  it('preserves bounded pagination diagnostics', () => {
    expect(safeRequestUrl('/projects?page=2&limit=20')).toBe(
      '/projects?page=2&limit=20',
    );
  });
  it('contains provider exceptions and retry diagnostics in the security-alert adapter without starting a worker', async () => {
    const logs: unknown[] = [];
    const error = new Error(canary);
    const fetch = jest.spyOn(global, 'fetch').mockRejectedValue(error);
    const spies = ['log', 'warn', 'error'].map((method) =>
      jest
        .spyOn(Logger.prototype, method as 'log')
        .mockImplementation((...args: unknown[]) => {
          logs.push(args);
        }),
    );
    try {
      const processor = new SecurityAlertProcessor(
        new ConfigService({
          SLACK_SECURITY_WEBHOOK_URL: `https://example.invalid/${canary}`,
          PAGERDUTY_ROUTING_KEY: canary,
        }),
      );
      const job = {
        data: {
          eventType: 'LOGIN_FAILURE',
          severity: 'HIGH',
          organizationId: 'synthetic',
          auditLogId: 'synthetic',
          message: 'Synthetic security event',
          timestamp: new Date().toISOString(),
          userId: null,
          ipAddress: null,
        },
        attemptsMade: 3,
        opts: { attempts: 3 },
      } as unknown as Job<SecurityAlertJobPayload>;
      await expect(processor.process(job)).rejects.not.toThrow(canary);
      processor.onJobFailed(job, error);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(JSON.stringify(logs).includes(canary)).toBe(false);
    } finally {
      fetch.mockRestore();
      for (const spy of spies) spy.mockRestore();
    }
  });
});
