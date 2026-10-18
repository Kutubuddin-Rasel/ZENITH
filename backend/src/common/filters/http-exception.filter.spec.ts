import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { HttpExceptionFilter } from './http-exception.filter';
import { validationFailure } from '../logging/safe-diagnostic.util';

describe('D2 actual HTTP exception release', () => {
  const canary = randomBytes(32).toString('base64url');
  const logs: unknown[] = [];
  const body = jest.fn<void, [{ message: unknown }]>();
  const status = jest.fn(() => ({ json: body }));
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({
        method: 'POST',
        url: `/api/integrations?code=${canary}`,
        headers: {},
        socket: {},
      }),
    }),
  } as unknown as ArgumentsHost;
  beforeEach(() => {
    logs.length = 0;
    body.mockClear();
    status.mockClear();
    jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation((...args: unknown[]) => {
        logs.push(args);
      });
  });
  afterEach(() => jest.restoreAllMocks());
  it.each([
    [new Error(canary), 500],
    [new BadRequestException(canary), 400],
    [
      new BadRequestException({
        message: [canary, { privateKey: canary }],
        cause: { accessToken: canary },
      }),
      400,
    ],
    [new ServiceUnavailableException(canary), 503],
    [
      new HttpException({ message: canary, query: canary, stack: canary }, 409),
      409,
    ],
  ])(
    'preserves safe status and excludes untrusted exception material case %#',
    (error, expected) => {
      new HttpExceptionFilter().catch(error, host);
      expect(status).toHaveBeenCalledWith(expected);
      expect(
        JSON.stringify({ body: body.mock.calls, logs }).includes(canary),
      ).toBe(false);
      expect(body).toHaveBeenCalledWith(
        expect.objectContaining({
          path: '/api/integrations',
          statusCode: expected,
        }),
      );
    },
  );
  it('preserves a reviewed unavailable code without reflecting an appended private body', () => {
    new HttpExceptionFilter().catch(
      new ServiceUnavailableException(
        `BILLING_CALLBACK_UNAVAILABLE: ${canary}`,
      ),
      host,
    );
    expect(body.mock.calls[0][0].message).toContain(
      'BILLING_CALLBACK_UNAVAILABLE',
    );
    expect(JSON.stringify(body.mock.calls).includes(canary)).toBe(false);
  });
  it.each([
    'GITHUB_CALLBACK_UNAVAILABLE',
    'PROJECT_TEMPLATE_CREATION_UNAVAILABLE',
    'RESOURCE_VISIBILITY_UNAVAILABLE',
    'SYSTEM_ANALYTICS_UNAVAILABLE',
    'AUTOMATION_ACTION_UNAVAILABLE',
    'WEBHOOK_DISPATCH_UNAVAILABLE',
    'NOTIFICATION_DISPATCH_UNAVAILABLE',
  ])('retains the existing %s contract without private suffixes', (code) => {
    new HttpExceptionFilter().catch(
      new HttpException(`${code}: ${canary}`, 501),
      host,
    );
    expect(status).toHaveBeenCalledWith(501);
    expect(body.mock.calls[0][0].message).toContain(`${code}:`);
    expect(JSON.stringify({ body: body.mock.calls, logs })).not.toContain(
      canary,
    );
  });
  it('reports validation fields without targets, values or custom constraint text', () => {
    const error = validationFailure([
      {
        property: 'accessToken',
        value: canary,
        constraints: { isString: `must be ${canary}` },
      },
    ]);
    new HttpExceptionFilter().catch(error, host);
    expect(body.mock.calls[0][0].message).toEqual(['accessToken is invalid']);
    expect(JSON.stringify(body.mock.calls).includes(canary)).toBe(false);
  });
});
