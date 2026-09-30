import { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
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
