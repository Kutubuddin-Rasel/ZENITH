import { ConflictException } from '@nestjs/common';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { lastValueFrom, of, throwError } from 'rxjs';
import { OptimisticLockingInterceptor } from './optimistic-locking.interceptor';

const interceptor = new OptimisticLockingInterceptor();
const context = new ExecutionContextHost([]);

it('maps only the optimistic lock mismatch to conflict', async () => {
  const error = Object.assign(new Error('version mismatch'), {
    name: 'OptimisticLockVersionMismatchError',
  });
  const result = lastValueFrom(
    interceptor.intercept(context, { handle: () => throwError(() => error) }),
  );
  await expect(result).rejects.toBeInstanceOf(ConflictException);
  await expect(result).rejects.toMatchObject({
    response: { error: 'OPTIMISTIC_LOCK_CONFLICT' },
    status: 409,
  });
});
it.each([new Error('unrelated'), 'opaque failure', null])(
  'propagates the original unrelated failure %p',
  async (error: unknown) => {
    await expect(
      lastValueFrom(
        interceptor.intercept(context, {
          handle: () => throwError(() => error),
        }),
      ),
    ).rejects.toBe(error);
  },
);
it('passes successful values through', async () => {
  await expect(
    lastValueFrom(
      interceptor.intercept(context, { handle: () => of({ version: 3 }) }),
    ),
  ).resolves.toEqual({ version: 3 });
});
