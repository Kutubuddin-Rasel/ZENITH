import { OnboardingProgress } from '../../../onboarding/entities/onboarding-progress.entity';
import { ForbiddenException } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { User } from '../../../users/entities/user.entity';
import { AuthUserRepository } from '../abstract/auth-user.repository.abstract';

/**
 * Step 2 — Concrete TypeORM implementation of the `AuthUserRepository` DIP
 * token. All TypeORM imports (`@InjectRepository`, `Repository`) are
 * confined to this file so the auth services never inject `User` directly.
 */
@Injectable()
export class PostgresAuthUserRepository implements AuthUserRepository {
  constructor(
    @InjectRepository(User)
    private readonly repo: Repository<User>,
  ) {}

  provisionRegistration(
    seed: Partial<User>,
    progress: Partial<OnboardingProgress>,
  ): Promise<User> {
    if (seed.id)
      throw new ForbiddenException('Registration must create a new identity');
    return this.repo.manager.transaction(async (manager) => {
      const user = await manager
        .getRepository(User)
        .save(manager.getRepository(User).create(seed));
      await manager.getRepository(OnboardingProgress).save({
        currentStep: progress.currentStep,
        steps: progress.steps,
        userId: user.id,
      });
      return user;
    });
  }

  findById(id: string): Promise<User | null> {
    return this.repo.findOne({ where: { id } });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.repo.findOne({ where: { email } });
  }

  create(seed: Partial<User>): User {
    return this.repo.create(seed);
  }

  save(user: User): Promise<User> {
    return this.repo.save(user);
  }
}
