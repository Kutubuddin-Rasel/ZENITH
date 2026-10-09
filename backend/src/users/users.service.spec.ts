/* eslint-disable @typescript-eslint/unbound-method, @typescript-eslint/no-unsafe-assignment */
import { Test, TestingModule } from '@nestjs/testing';
import { ClsService } from 'nestjs-cls';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { UsersService } from './users.service';
import { User } from './entities/user.entity';
import { AuditLogsService } from '../audit/audit-logs.service';
import { UserRepository } from '../database/repositories/user.repository';
import { USER_DELETED_EVENT } from '../core/events/payloads/user-deleted.event';

/**
 * Step 3 baseline: UsersService is now a pure domain service. The auth concerns
 * (password rotation, secret scrubbing, session revocation) have moved to
 * `UserPasswordService` / `UserLifecycleService` and are covered by their own
 * specs in the auth module.
 */
describe('UsersService', () => {
  let service: UsersService;
  let userRepo: jest.Mocked<UserRepository>;
  let auditLogsService: { log: jest.Mock };
  let clsService: { get: jest.Mock };
  let eventEmitter: { emit: jest.Mock };

  const mockUser: User = {
    id: 'user-123',
    email: 'test@example.com',
    name: 'Test User',
    passwordHash: 'hashed-password',
    hashedRefreshToken: 'hashed-refresh',
    isActive: true,
    isSuperAdmin: false,
    organizationId: 'org-123',
    defaultRole: 'Developer',
    passwordVersion: 3,
    mustChangePassword: false,
    avatarUrl: undefined,
    emailVerified: true,
    emailVerificationToken: null,
    emailVerificationExpiry: null,
  } as User;

  beforeEach(async () => {
    auditLogsService = { log: jest.fn().mockResolvedValue(undefined) };
    clsService = { get: jest.fn().mockReturnValue('request-123') };
    eventEmitter = { emit: jest.fn().mockReturnValue(true) };

    userRepo = {
      create: jest.fn().mockImplementation((dto: Partial<User>) => dto as User),
      save: jest
        .fn()
        .mockImplementation((user: User) =>
          Promise.resolve({ ...mockUser, ...user }),
        ),
      findOne: jest.fn(),
      findByEmail: jest.fn(),
      findMany: jest.fn(),
      findByVerificationToken: jest.fn(),
      updateEmailVerification: jest.fn(),
      searchUsers: jest.fn(),
      findAllWithMemberships: jest.fn(),
      findUnassigned: jest.fn(),
    } as unknown as jest.Mocked<UserRepository>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: UserRepository, useValue: userRepo },
        { provide: AuditLogsService, useValue: auditLogsService },
        { provide: ClsService, useValue: clsService },
        { provide: EventEmitter2, useValue: eventEmitter },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  function storedUser(seed: Partial<User> = {}) {
    let stored = { ...mockUser, ...seed };
    userRepo.findOne.mockImplementation(() => Promise.resolve({ ...stored }));
    userRepo.findByVerificationToken.mockImplementation(() =>
      Promise.resolve({ ...stored }),
    );
    userRepo.save.mockImplementation((user) => {
      stored = { ...stored, ...user } as User;
      return Promise.resolve({ ...stored });
    });
    userRepo.update = jest.fn().mockImplementation((id, patch) => {
      if (id === stored.id) stored = { ...stored, ...patch } as User;
      return Promise.resolve();
    });
    userRepo.updateEmailVerification.mockImplementation((_token, verified) => {
      stored = {
        ...stored,
        emailVerified: verified,
        emailVerificationToken: null,
        emailVerificationExpiry: null,
      };
      return Promise.resolve();
    });
    return () => stored;
  }

  it('preserves profile whitelist, returned identity and password state', async () => {
    const stored = storedUser();
    const result = await service.update(mockUser.id, {
      name: 'Updated profile',
      avatarUrl: 'https://example.invalid/avatar',
      isActive: false,
    });
    expect(result).toMatchObject({
      name: 'Updated profile',
      avatarUrl: 'https://example.invalid/avatar',
      isActive: true,
    });
    expect(stored()).toMatchObject({
      passwordHash: mockUser.passwordHash,
      passwordVersion: mockUser.passwordVersion,
      isActive: true,
    });
  });

  it('persists activation without changing profile or password state', async () => {
    const stored = storedUser();
    const result = await service.setActive(mockUser.id, false);
    expect(result.isActive).toBe(false);
    expect(stored()).toMatchObject({
      isActive: false,
      name: mockUser.name,
      passwordHash: mockUser.passwordHash,
      passwordVersion: mockUser.passwordVersion,
    });
  });

  it('verifies email, clears its pending credential and preserves password state', async () => {
    const stored = storedUser({
      emailVerified: false,
      emailVerificationToken: 'a'.repeat(64),
      emailVerificationExpiry: new Date(Date.now() + 60000),
    });
    await expect(service.verifyEmail('a'.repeat(64))).resolves.toMatchObject({
      success: true,
    });
    expect(stored()).toMatchObject({
      emailVerified: true,
      emailVerificationToken: null,
      emailVerificationExpiry: null,
      passwordHash: mockUser.passwordHash,
      passwordVersion: mockUser.passwordVersion,
    });
    expect(auditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'EMAIL_VERIFIED' }),
    );
  });

  it('clears expired verification state without verifying email or changing password state', async () => {
    const stored = storedUser({
      emailVerified: false,
      emailVerificationToken: 'a'.repeat(64),
      emailVerificationExpiry: new Date(0),
    });
    await expect(service.verifyEmail('a'.repeat(64))).rejects.toThrow(
      BadRequestException,
    );
    expect(stored()).toMatchObject({
      emailVerified: false,
      emailVerificationToken: null,
      emailVerificationExpiry: null,
      passwordHash: mockUser.passwordHash,
      passwordVersion: mockUser.passwordVersion,
    });
    expect(auditLogsService.log).not.toHaveBeenCalled();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('creates a user with sane defaults', async () => {
      await service.create('new@example.com', 'hashed-password', 'New User');

      expect(userRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'new@example.com',
          passwordHash: 'hashed-password',
          name: 'New User',
          isSuperAdmin: false,
          passwordVersion: 1,
          emailVerified: false,
        }),
      );
      expect(userRepo.save).toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('returns every user when no organisation is provided', async () => {
      userRepo.findMany.mockResolvedValue([mockUser]);
      await service.findAll();
      expect(userRepo.findMany).toHaveBeenCalledWith();
    });

    it('scopes results to the organisation when provided', async () => {
      userRepo.findMany.mockResolvedValue([mockUser]);
      await service.findAll('org-123');
      expect(userRepo.findMany).toHaveBeenCalledWith({
        where: { organizationId: 'org-123' },
      });
    });
  });

  describe('findOneById', () => {
    it('returns the user when found', async () => {
      userRepo.findOne.mockResolvedValue(mockUser);
      const result = await service.findOneById('user-123');
      expect(result).toEqual(mockUser);
    });

    it('throws NotFoundException when missing', async () => {
      userRepo.findOne.mockResolvedValue(null);
      await expect(service.findOneById('missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findOneByEmail', () => {
    it('lower-cases the email before lookup', async () => {
      userRepo.findOne.mockResolvedValue(mockUser);
      await service.findOneByEmail('TEST@EXAMPLE.COM');
      expect(userRepo.findOne).toHaveBeenCalledWith({
        where: { email: 'test@example.com' },
      });
    });

    it('returns null when not found', async () => {
      userRepo.findOne.mockResolvedValue(null);
      const result = await service.findOneByEmail('missing@example.com');
      expect(result).toBeNull();
    });
  });

  describe('verifyEmail', () => {
    const token = 'a'.repeat(64);

    it('rejects malformed tokens before hitting the DB', async () => {
      await expect(service.verifyEmail('short')).rejects.toThrow(
        BadRequestException,
      );
      expect(userRepo.findByVerificationToken).not.toHaveBeenCalled();
    });

    it('is idempotent for already-verified users', async () => {
      userRepo.findByVerificationToken.mockResolvedValue({
        ...mockUser,
        emailVerified: true,
      } as User);
      const result = await service.verifyEmail(token);
      expect(result).toEqual({
        success: true,
        message: 'Email is already verified',
      });
    });
  });

  describe('deleteAccount', () => {
    it('anonymises domain PII and emits USER_DELETED_EVENT', async () => {
      storedUser();

      const result = await service.deleteAccount('user-123');

      expect(result.success).toBe(true);
      expect(userRepo.update).toHaveBeenCalledWith(
        'user-123',
        expect.objectContaining({
          isActive: false,
          name: 'Deleted User',
          email: expect.stringContaining('deleted-'),
          avatarUrl: undefined,
        }),
      );

      // Secrets are NOT scrubbed here any more — that is the listener's job.
      const patch = userRepo.update.mock.calls[0]?.[1];
      expect(patch).not.toHaveProperty('passwordHash');
      expect(patch).not.toHaveProperty('hashedRefreshToken');

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        USER_DELETED_EVENT,
        expect.objectContaining({
          userId: 'user-123',
          originalEmail: 'test@example.com',
          originalName: 'Test User',
          organizationId: 'org-123',
          requestId: 'request-123',
        }),
      );
    });

    it('logs a CRITICAL audit event', async () => {
      storedUser();
      await service.deleteAccount('user-123');
      expect(auditLogsService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'USER_DELETED',
          action_type: 'DELETE',
          metadata: expect.objectContaining({
            severity: 'CRITICAL',
            originalEmail: 'test@example.com',
            originalName: 'Test User',
          }),
        }),
      );
    });

    it('throws NotFoundException when the user does not exist', async () => {
      userRepo.findOne.mockResolvedValue(null);
      await expect(service.deleteAccount('missing')).rejects.toThrow(
        NotFoundException,
      );
      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });
  });
});
