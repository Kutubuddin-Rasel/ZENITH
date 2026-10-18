import { ExecutionContext, StreamableFile } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import { TransformInterceptor } from './transform.interceptor';

describe('TransformInterceptor release shape', () => {
  const context = {
    switchToHttp: () => ({
      getResponse: () => ({ statusCode: 201 }),
      getRequest: () => ({}),
    }),
  } as unknown as ExecutionContext;
  it('preserves native StreamableFile identity for private byte transport', async () => {
    const file = new StreamableFile(Buffer.from('synthetic approved CSV'));
    const result = await firstValueFrom(
      new TransformInterceptor().intercept(context, { handle: () => of(file) }),
    );
    expect(result).toBe(file);
  });
  it('preserves ordinary JSON response shape', async () => {
    const result = await firstValueFrom(
      new TransformInterceptor().intercept(context, {
        handle: () => of({ value: 'owned' }),
      }),
    );
    expect(result).toMatchObject({
      success: true,
      statusCode: 201,
      message: 'Operation successful',
      data: { value: 'owned' },
    });
  });
});
