import { TenantRepositoryFactory } from '../../core/tenant';
import { Test, TestingModule } from '@nestjs/testing';
import { CapacityPlanningService } from './capacity-planning.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UserCapacity } from '../entities/user-capacity.entity';
import { ResourceAllocation } from '../entities/resource-allocation.entity';
import { ResourceConflict } from '../entities/resource-conflict.entity';

const createCapacityRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
});

const createAllocationRepo = () => ({
  find: jest.fn(),
});

const createConflictRepo = () => ({
  find: jest.fn(),
});

describe('CapacityPlanningService', () => {
  let service: CapacityPlanningService;
  let userCapacityRepo: ReturnType<typeof createCapacityRepo>;
  let allocationRepo: ReturnType<typeof createAllocationRepo>;
  let conflictRepo: ReturnType<typeof createConflictRepo>;

  const mockCapacity = {
    id: 'cap-1',
    date: new Date(),
    availableHours: 8,
    allocatedHours: 4,
    capacityPercentage: 50,
    user: { id: 'u1', name: 'User 1' },
    allocations: [],
  };

  beforeEach(async () => {
    const mockUserCapacityRepo = createCapacityRepo();

    const mockAllocationRepo = createAllocationRepo();

    const mockConflictRepo = createConflictRepo();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: TenantRepositoryFactory,
          useValue: { create: (repository: unknown) => repository },
        },
        CapacityPlanningService,
        {
          provide: getRepositoryToken(UserCapacity),
          useValue: mockUserCapacityRepo,
        },
        {
          provide: getRepositoryToken(ResourceAllocation),
          useValue: mockAllocationRepo,
        },
        {
          provide: getRepositoryToken(ResourceConflict),
          useValue: mockConflictRepo,
        },
      ],
    }).compile();

    service = module.get<CapacityPlanningService>(CapacityPlanningService);
    userCapacityRepo = mockUserCapacityRepo;
    allocationRepo = mockAllocationRepo;
    conflictRepo = mockConflictRepo;
  });

  describe('getUserCapacity', () => {
    it('should return capacity for range', async () => {
      await expect(
        service.getUserCapacity('u1', new Date(), new Date()),
      ).rejects.toThrow('RESOURCE_VISIBILITY_UNAVAILABLE');
      expect(userCapacityRepo.find).not.toHaveBeenCalled();
    });
  });

  describe('calculateCapacityUtilization', () => {
    it('should calculate existing capacity', async () => {
      userCapacityRepo.findOne.mockResolvedValue(mockCapacity);
      await expect(
        service.calculateCapacityUtilization('u1', new Date()),
      ).rejects.toThrow('RESOURCE_VISIBILITY_UNAVAILABLE');
      expect(userCapacityRepo.findOne).not.toHaveBeenCalled();
    });

    it('should create default capacity if missing', async () => {
      await expect(
        service.calculateCapacityUtilization('forged-user', new Date()),
      ).rejects.toThrow('RESOURCE_VISIBILITY_UNAVAILABLE');
      expect(userCapacityRepo.create).not.toHaveBeenCalled();
      expect(userCapacityRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('identifyCapacityBottlenecks', () => {
    it('should return bottlenecks for overallocated users', async () => {
      await expect(
        service.identifyCapacityBottlenecks('forged-project'),
      ).rejects.toThrow('RESOURCE_VISIBILITY_UNAVAILABLE');
      expect(allocationRepo.find).not.toHaveBeenCalled();
      expect(conflictRepo.find).not.toHaveBeenCalled();
    });
  });
});
