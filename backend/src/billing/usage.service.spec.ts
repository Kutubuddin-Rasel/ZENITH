import { TenantRepositoryFactory } from '../core/tenant';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource, DeepPartial } from 'typeorm';
import { UsageService } from './usage.service';
import { UsageRecord } from './entities/usage-record.entity';
import { Organization } from '../organizations/entities/organization.entity';
import { AuditLogsService } from '../audit/audit-logs.service';

describe('UsageService local persistence/result contracts', () => {
  const query = {
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    getRawMany: jest.fn(),
  };
  const repo = {
    create: jest.fn((data: DeepPartial<UsageRecord>) =>
      Object.assign(new UsageRecord(), data),
    ),
    save: jest.fn((record: UsageRecord) => Promise.resolve(record)),
    createQueryBuilder: jest.fn(() => query),
  };
  let service: UsageService;
  beforeEach(async () => {
    jest.clearAllMocks();
    query.getRawMany.mockResolvedValue([]);
    repo.save.mockImplementation((record: UsageRecord) =>
      Promise.resolve(record),
    );
    const module = await Test.createTestingModule({
      providers: [
        {
          provide: TenantRepositoryFactory,
          useValue: { create: (repository: unknown) => repository },
        },
        UsageService,
        { provide: ConfigService, useValue: new ConfigService({}) },
        { provide: getRepositoryToken(UsageRecord), useValue: repo },
        { provide: getRepositoryToken(Organization), useValue: {} },
        { provide: DataSource, useValue: {} },
        { provide: AuditLogsService, useValue: {} },
        { provide: EventEmitter2, useValue: new EventEmitter2() },
      ],
    }).compile();
    service = module.get(UsageService);
  });
  it.each([undefined, 0, 3])(
    'retains single-entity save and quantity %p',
    async (quantity) => {
      const result = await service.trackUsage(
        'local-org',
        'api_calls',
        quantity,
        'synthetic-item',
      );
      expect(result).toBeInstanceOf(UsageRecord);
      expect(result.quantity).toBe(quantity === undefined ? 1 : quantity);
      expect(repo.save).toHaveBeenCalledWith(result);
      expect(repo.create).toHaveBeenCalledWith({
        organizationId: 'local-org',
        metric: 'api_calls',
        quantity: quantity === undefined ? 1 : quantity,
        stripeSubscriptionItemId: 'synthetic-item',
      });
    },
  );
  it('propagates save failure', async () => {
    const error = new Error('synthetic save failure');
    repo.save.mockRejectedValueOnce(error);
    await expect(service.trackUsage('local-org', 'api_calls')).rejects.toBe(
      error,
    );
  });
  it('retains numeric aggregate conversion and organization predicate', async () => {
    query.getRawMany.mockResolvedValue([
      { metric: 'strings', total: '10', unreported: '2' },
      { metric: 'null', total: null, unreported: null },
      { metric: 'zero', total: 0, unreported: '0' },
    ]);
    await expect(service.getUsageSummary('local-org')).resolves.toEqual([
      { metric: 'strings', total: 10, unreported: 2 },
      { metric: 'null', total: 0, unreported: 0 },
      { metric: 'zero', total: 0, unreported: 0 },
    ]);
    expect(query.where).toHaveBeenCalledWith('u.organizationId = :orgId', {
      orgId: 'local-org',
    });
  });
  it('retains empty summary result', async () => {
    await expect(service.getUsageSummary('local-org')).resolves.toEqual([]);
  });
  it('propagates summary query failure', async () => {
    const error = new Error('synthetic summary failure');
    query.getRawMany.mockRejectedValueOnce(error);
    await expect(service.getUsageSummary('local-org')).rejects.toBe(error);
  });
});
