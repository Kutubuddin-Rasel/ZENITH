import { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { ThrottlerRequest, ThrottlerStorage } from '@nestjs/throttler';
import {
  UserThrottlerGuard,
  WORKFLOW_THROTTLE_KEY,
} from './user-throttler.guard';

class ExposedGuard extends UserThrottlerGuard {
  public override getTracker(req: Record<string, unknown>): Promise<string> {
    return super.getTracker(req);
  }
  public override getLimit(ctx: ExecutionContext): Promise<number> {
    return super.getLimit(ctx);
  }
  public override getTtl(ctx: ExecutionContext): Promise<number> {
    return super.getTtl(ctx);
  }
  public override handleRequest(props: ThrottlerRequest): Promise<boolean> {
    return super.handleRequest(props);
  }
}

const guard = new ExposedGuard(
  [{ ttl: 60000, limit: 100 }],
  { increment: jest.fn() },
  new Reflector(),
  new ConfigService(),
);
function context(config?: { ttl: number; limit: number }) {
  function handler() {}
  if (config) Reflect.defineMetadata(WORKFLOW_THROTTLE_KEY, config, handler);
  return new ExecutionContextHost([], undefined, handler);
}

it.each([
  [{ user: { id: 'member' }, url: '/workflow' }, 'user:member:/workflow'],
  [{}, 'user:anonymous:unknown'],
])('retains tracking key %p', async (req, expected) => {
  await expect(guard.getTracker(req)).resolves.toBe(expected);
});
it.each(['tracker', 'limit', 'ttl'])(
  'Promise ordering: settles %s before a queued checkpoint',
  async (kind) => {
    const trace: string[] = [];
    const result =
      kind === 'tracker'
        ? guard.getTracker({ user: { id: 'member' }, url: '/workflow' })
        : kind === 'limit'
          ? guard.getLimit(context())
          : guard.getTtl(context());
    const settled = result.then((value: string | number) => {
      trace.push('fulfilled');
      return value;
    });
    queueMicrotask(() => trace.push('checkpoint'));
    await expect(settled).resolves.toBe(
      kind === 'tracker'
        ? 'user:member:/workflow'
        : kind === 'limit'
          ? 100
          : 60000,
    );
    expect(trace).toEqual(['fulfilled', 'checkpoint']);
  },
);
it('Promise ordering: increments the actual ThrottlerGuard counter before a queued checkpoint', async () => {
  const trace: string[] = [];
  const increment = jest.fn<ReturnType<ThrottlerStorage['increment']>, []>(
    () => {
      trace.push('increment');
      return Promise.resolve({
        totalHits: 1,
        timeToExpire: 60,
        isBlocked: false,
        timeToBlockExpire: 0,
      });
    },
  );
  const requestGuard = new ExposedGuard(
    [{ ttl: 60000, limit: 100 }],
    { increment },
    new Reflector(),
    new ConfigService(),
  );
  await requestGuard.onModuleInit();
  const pending = requestGuard.handleRequest({
    context: new ExecutionContextHost([
      { user: { id: 'member' }, url: '/workflow' },
      {},
    ]),
    limit: 100,
    ttl: 60000,
    blockDuration: 60000,
    throttler: { name: 'default', ttl: 60000, limit: 100, setHeaders: false },
    getTracker: (req) => requestGuard.getTracker(req),
    generateKey: () => 'synthetic-counter',
  });
  queueMicrotask(() => trace.push('checkpoint'));
  await expect(pending).resolves.toBe(true);
  expect(increment).toHaveBeenCalledWith(
    'synthetic-counter',
    60000,
    100,
    60000,
    'default',
  );
  expect(trace).toEqual(['increment', 'checkpoint']);
});
it('retains default limit and TTL', async () => {
  await expect(guard.getLimit(context())).resolves.toBe(100);
  await expect(guard.getTtl(context())).resolves.toBe(60000);
});
it.each([
  { limit: 5, ttl: 60 },
  { limit: 0, ttl: 0 },
])('retains explicit metadata %p', async (config) => {
  await expect(guard.getLimit(context(config))).resolves.toBe(config.limit);
  await expect(guard.getTtl(context(config))).resolves.toBe(config.ttl * 1000);
});
it('rejects rather than synchronously throwing on a tracker getter failure', async () => {
  const error = new Error('getter failed');
  const req = {};
  Object.defineProperty(req, 'user', {
    get() {
      throw error;
    },
  });
  await expect(guard.getTracker(req)).rejects.toBe(error);
});
it.each(['limit', 'ttl'])(
  'retains rejected Promise on %s context failure',
  async (kind) => {
    const ctx = context();
    const error = new Error('context failed');
    jest.spyOn(ctx, 'getHandler').mockImplementation(() => {
      throw error;
    });
    await expect(
      kind === 'limit' ? guard.getLimit(ctx) : guard.getTtl(ctx),
    ).rejects.toBe(error);
  },
);
