import { Test } from '@nestjs/testing';
import { SessionQueryService } from './session-query.service';
import { SESSION_STORE_TOKEN } from '../constants/session.tokens';
import { SessionStatus } from '../entities/session.entity';

describe('Session statistics authority', () => {
  const store = {
    countByStatus: jest.fn(),
    countSuspicious: jest.fn(),
    countLocked: jest.fn(),
    findAllActive: jest.fn(),
  };
  let query: SessionQueryService;
  beforeEach(async () => {
    jest.resetAllMocks();
    query = (
      await Test.createTestingModule({
        providers: [
          SessionQueryService,
          { provide: SESSION_STORE_TOKEN, useValue: store },
        ],
      }).compile()
    ).get(SessionQueryService);
  });
  it('returns actual repository counts and duration', async () => {
    store.countByStatus.mockImplementation((status: SessionStatus) =>
      Promise.resolve(
        status === SessionStatus.ACTIVE
          ? 2
          : status === SessionStatus.EXPIRED
            ? 3
            : 4,
      ),
    );
    store.countSuspicious.mockResolvedValue(5);
    store.countLocked.mockResolvedValue(6);
    store.findAllActive.mockResolvedValue([
      { createdAt: new Date(Date.now() - 1000), isConcurrent: true },
      { createdAt: new Date(Date.now() - 3000), isConcurrent: false },
    ]);
    const stats = await query.getSessionStats();
    expect(stats).toMatchObject({
      totalActive: 2,
      totalExpired: 3,
      totalTerminated: 4,
      totalSuspicious: 5,
      totalLocked: 6,
      concurrentSessions: 1,
    });
    expect(stats.averageSessionDuration).toBeGreaterThanOrEqual(2000);
  });
  it('propagates repository failure instead of fabricating zeros', async () => {
    store.countByStatus.mockRejectedValue(new Error('synthetic unavailable'));
    store.countSuspicious.mockResolvedValue(0);
    store.countLocked.mockResolvedValue(0);
    await expect(query.getSessionStats()).rejects.toThrow(
      'synthetic unavailable',
    );
    expect(store.findAllActive).not.toHaveBeenCalled();
  });
});
