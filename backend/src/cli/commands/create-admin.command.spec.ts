import { Test } from '@nestjs/testing';
import { DeepPartial } from 'typeorm';
import * as argon2 from 'argon2';
import { UserRepository } from '../../database/repositories/user.repository';
import { User } from '../../users/entities/user.entity';
import { CreateAdminCommand } from './create-admin.command';

jest.mock('argon2', () => ({
  hash: jest.fn().mockResolvedValue('synthetic-hash'),
  argon2id: 2,
}));
class ExitSignal extends Error {}

describe('registered create-admin repository contract', () => {
  const repo = {
    findByEmail: jest.fn<Promise<User | null>, [string]>(),
    create: jest.fn((data: DeepPartial<User>) =>
      Object.assign(new User(), data),
    ),
    save: jest.fn((user: User) => Promise.resolve(user)),
  };
  let command: CreateAdminCommand;
  let exits: jest.SpyInstance;
  beforeEach(async () => {
    jest.clearAllMocks();
    repo.findByEmail.mockResolvedValue(null);
    repo.save.mockImplementation((user: User) => Promise.resolve(user));
    exits = jest.spyOn(process, 'exit').mockImplementation(() => {
      throw new ExitSignal();
    });
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const module = await Test.createTestingModule({
      providers: [
        CreateAdminCommand,
        { provide: UserRepository, useValue: repo },
      ],
    }).compile();
    command = module.get(CreateAdminCommand);
  });
  afterEach(() => jest.restoreAllMocks());

  // A real process exits on the first call. This terminal mock throws; the
  // existing command catch may call exit again, so assert the first exit intent.
  it('creates through the registered token with unchanged explicit admin flags', async () => {
    await expect(
      command.run([
        'ADMIN@example.test',
        'synthetic-password',
        'Fixture Admin',
      ]),
    ).rejects.toBeInstanceOf(ExitSignal);
    expect(repo.findByEmail).toHaveBeenCalledWith('admin@example.test');
    expect(repo.create).toHaveBeenCalledWith({
      email: 'admin@example.test',
      passwordHash: 'synthetic-hash',
      name: 'Fixture Admin',
      isSuperAdmin: true,
      isActive: true,
      mustChangePassword: false,
      passwordVersion: 3,
    });
    expect(argon2.hash).toHaveBeenCalledWith('synthetic-password', {
      type: 2,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });
    expect(repo.save).toHaveBeenCalledWith(repo.create.mock.results[0].value);
    expect(exits).toHaveBeenNthCalledWith(1, 0);
  });
  it('rejects an existing email before hashing or writing', async () => {
    repo.findByEmail.mockResolvedValue(
      Object.assign(new User(), { email: 'existing@example.test' }),
    );
    await expect(
      command.run(['existing@example.test', 'synthetic-password']),
    ).rejects.toBeInstanceOf(ExitSignal);
    expect(argon2.hash).not.toHaveBeenCalled();
    expect(repo.create).not.toHaveBeenCalled();
    expect(repo.save).not.toHaveBeenCalled();
    expect(exits).toHaveBeenNthCalledWith(1, 1);
  });
  it('reports persistence failure as failure', async () => {
    repo.save.mockRejectedValueOnce(new Error('synthetic persistence failure'));
    await expect(
      command.run(['admin@example.test', 'synthetic-password']),
    ).rejects.toBeInstanceOf(ExitSignal);
    expect(exits).toHaveBeenNthCalledWith(1, 1);
  });
  it('does not hash or write after lookup failure', async () => {
    repo.findByEmail.mockRejectedValue(new Error('synthetic lookup failure'));
    await expect(
      command.run(['admin@example.test', 'synthetic-password']),
    ).rejects.toBeInstanceOf(ExitSignal);
    expect(argon2.hash).not.toHaveBeenCalled();
    expect(repo.create).not.toHaveBeenCalled();
    expect(repo.save).not.toHaveBeenCalled();
    expect(exits).toHaveBeenNthCalledWith(1, 1);
  });
});
