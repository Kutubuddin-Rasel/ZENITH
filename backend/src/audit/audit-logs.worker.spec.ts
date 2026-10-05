import { Test } from '@nestjs/testing';
import { AuditLogsWorker } from './audit-logs.worker';
import { ClickHouseClient } from './clickhouse.client';

describe('AuditLogsWorker lifecycle', () => {
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('clears its periodic flush timer when the owning Nest module closes', async () => {
    jest.useFakeTimers();
    const module = await Test.createTestingModule({
      providers: [
        AuditLogsWorker,
        { provide: ClickHouseClient, useValue: { insertBatch: jest.fn() } },
      ],
    }).compile();
    expect(jest.getTimerCount()).toBe(1);
    await module.close();
    expect(jest.getTimerCount()).toBe(0);
  });
});
