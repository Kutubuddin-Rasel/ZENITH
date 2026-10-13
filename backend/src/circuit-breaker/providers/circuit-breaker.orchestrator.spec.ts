import { CircuitBreakerOrchestrator } from './circuit-breaker.orchestrator';
import { CircuitBreakerEventBinder } from './circuit-breaker-event.binder';
import { RedisCircuitStateSync } from './redis-circuit-state-sync';

describe('CircuitBreakerOrchestrator actual CommonJS execution', () => {
  let service: CircuitBreakerOrchestrator;
  beforeEach(() => {
    service = new CircuitBreakerOrchestrator(
      { bind: jest.fn() } as unknown as CircuitBreakerEventBinder,
      {
        attach: jest.fn(),
        hydrate: jest.fn().mockResolvedValue(undefined),
      } as unknown as RedisCircuitStateSync,
    );
  });
  afterEach(() => service.onModuleDestroy());
  it('constructs the real breaker and runs current actions under one shared name', async () => {
    expect(
      await service.execute({ name: 'redis' }, () => Promise.resolve('first')),
    ).toBe('first');
    expect(
      await service.execute({ name: 'redis' }, () => Promise.resolve('second')),
    ).toBe('second');
    expect(service.getAllBreakerStates()).toHaveLength(1);
    expect(service.getAllBreakerStates()[0].stats.successes).toBe(2);
    expect(service.getAllBreakerStates()[0].stats.failures).toBe(0);
  });
  it('uses each invocation fallback and rejects when none is provided', async () => {
    const fail = (): Promise<string> => Promise.reject(new Error('controlled'));
    expect(
      await service.execute({ name: 'redis' }, fail, () => 'safe-first'),
    ).toBe('safe-first');
    expect(
      await service.execute({ name: 'redis' }, fail, () => 'safe-second'),
    ).toBe('safe-second');
    await expect(service.execute({ name: 'redis' }, fail)).rejects.toThrow(
      'controlled',
    );
    expect(service.getAllBreakerStates()[0].stats.failures).toBe(3);
  });
});
