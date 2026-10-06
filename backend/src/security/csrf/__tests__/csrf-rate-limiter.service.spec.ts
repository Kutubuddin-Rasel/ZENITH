import { Test, TestingModule } from '@nestjs/testing';
import { SECURITY_STORE_TOKEN } from '../../../cache/constants/cache.tokens';
import { ConfigService } from '@nestjs/config';
import { CsrfConfigService } from '../config/csrf-config.service';
import { CSRF_CONFIG_TOKEN } from '../constants/csrf.tokens';
import { CsrfRateLimiterService } from '../services/csrf-rate-limiter.service';

/**
 * Locks the penalty-box state machine and D26 correction of inherited fail-open assertions.
 */
describe('CsrfRateLimiterService', () => {
  let service: CsrfRateLimiterService;
  const store = {
    incr: jest.fn(),
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
    exists: jest.fn(),
    expire: jest.fn(),
    ttl: jest.fn(),
  };
  const config = {
    tokenTtlSeconds: 3600,
    failureThreshold: 10,
    failureWindowSeconds: 300,
    banDurationSeconds: 300,
    headerName: 'X-CSRF-Token',
    cookieName: 'csrf_token',
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CsrfRateLimiterService,
        { provide: SECURITY_STORE_TOKEN, useValue: store },
        { provide: CSRF_CONFIG_TOKEN, useValue: config },
      ],
    }).compile();
    service = module.get(CsrfRateLimiterService);
  });

  it('normalizes valid numeric overrides and rejects ambiguous abuse configuration', () => {
    const valid = new CsrfConfigService(
      new ConfigService({ CSRF_FAILURE_THRESHOLD: '12' }),
    );
    expect(valid.failureThreshold).toBe(12);
    expect(
      () =>
        new CsrfConfigService(
          new ConfigService({ CSRF_FAILURE_THRESHOLD: 'bad' }),
        ),
    ).toThrow('Invalid CSRF configuration');
  });
  describe('isBanned', () => {
    it('returns true only when the ban key value is exactly "1"', async () => {
      store.get.mockResolvedValueOnce('1');
      await expect(service.isBanned('1.2.3.4')).resolves.toBe(true);
      expect(store.get).toHaveBeenCalledWith('csrf_ban:1.2.3.4');
    });

    it('returns false on missing ban key', async () => {
      store.get.mockResolvedValueOnce(null);
      await expect(service.isBanned('1.2.3.4')).resolves.toBe(false);
    });

    it('rejects when Redis throws (D26 correction of legacy fail-open case)', async () => {
      store.get.mockRejectedValueOnce(new Error('redis down'));
      await expect(service.isBanned('1.2.3.4')).rejects.toThrow('redis down');
    });
  });

  it('rejects corrupt ban state and false ban writes', async () => {
    store.get.mockResolvedValueOnce('0');
    await expect(service.isBanned('1.2.3.4')).rejects.toThrow('unavailable');
    store.incr.mockResolvedValueOnce(10);
    store.set.mockResolvedValueOnce(false);
    await expect(service.recordFailure('1.2.3.4')).rejects.toThrow(
      'unavailable',
    );
  });
  describe('recordFailure', () => {
    it('sets expire ONLY on the first failure (counter == 1)', async () => {
      store.incr.mockResolvedValueOnce(1);
      const result = await service.recordFailure('1.2.3.4');
      expect(store.incr).toHaveBeenCalledWith('csrf_fail:1.2.3.4', {
        ttl: 300,
      });
      expect(store.expire).not.toHaveBeenCalled(); // Atomic TTL belongs to ISecurityStore.incr.
      expect(result).toEqual({ failureCount: 1, banTriggered: false });
    });

    it('does NOT re-set expire on subsequent failures below threshold', async () => {
      store.incr.mockResolvedValueOnce(2);
      const result = await service.recordFailure('1.2.3.4');
      expect(store.expire).not.toHaveBeenCalled();
      expect(result).toEqual({ failureCount: 2, banTriggered: false });
    });

    it('triggers ban at threshold and writes ban key with banDuration TTL', async () => {
      store.incr.mockResolvedValueOnce(10);
      store.set.mockResolvedValueOnce(true);
      const result = await service.recordFailure('1.2.3.4');
      expect(store.set).toHaveBeenCalledWith('csrf_ban:1.2.3.4', '1', {
        ttl: 300,
      });
      expect(result).toEqual({ failureCount: 10, banTriggered: true });
    });

    it('triggers ban on any failure past the threshold (idempotent)', async () => {
      store.incr.mockResolvedValueOnce(11);
      store.set.mockResolvedValueOnce(true);
      const result = await service.recordFailure('1.2.3.4');
      expect(store.set).toHaveBeenCalledTimes(1);
      expect(result.banTriggered).toBe(true);
    });

    it('rejects when incr throws (D26 correction of legacy fake-zero case)', async () => {
      store.incr.mockRejectedValueOnce(new Error('redis down'));
      await expect(service.recordFailure('1.2.3.4')).rejects.toThrow(
        'redis down',
      );
    });

    it('rejects when ban write fails (D26 correction of legacy degraded case)', async () => {
      store.incr.mockResolvedValueOnce(10);
      store.set.mockRejectedValueOnce(new Error('ban write failed'));
      await expect(service.recordFailure('1.2.3.4')).rejects.toThrow(
        'ban write failed',
      );
    });
  });
});
