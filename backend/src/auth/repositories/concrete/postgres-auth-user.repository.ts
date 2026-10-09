import { OnboardingProgress } from '../../../onboarding/entities/onboarding-progress.entity';
import { ForbiddenException } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { Organization } from '../../../organizations/entities/organization.entity';
import { withAuthScope } from '../../../database/tenant-auth-scope';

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
    workspaceName?: string,
  ): Promise<User> {
    if (seed.id || seed.organizationId)
      throw new ForbiddenException('Registration must create a new identity');
    const userId = randomUUID();
    const organizationId = workspaceName ? randomUUID() : undefined;
    return withAuthScope(
      this.repo.manager,
      'registration',
      userId,
      async (manager) => {
        if (organizationId)
          await manager
            .getRepository(Organization)
            .save({ id: organizationId, name: workspaceName });
        const user = await manager
          .getRepository(User)
          .save(
            manager
              .getRepository(User)
              .create({ ...seed, id: userId, organizationId }),
          );
        await manager.getRepository(OnboardingProgress).save({
          currentStep: progress.currentStep,
          steps: progress.steps,
          userId: user.id,
        });
        return user;
      },
      organizationId,
    );
  }

  findById(id: string): Promise<User | null> {
    return withAuthScope(this.repo.manager, 'user-id', id, (manager) =>
      manager.getRepository(User).findOne({ where: { id } }),
    );
  }

  findByEmail(email: string): Promise<User | null> {
    return withAuthScope(this.repo.manager, 'user-email', email, (manager) =>
      manager.getRepository(User).findOne({ where: { email } }),
    );
  }

  create(seed: Partial<User>): User {
    return this.repo.create(seed);
  }

  save(user: User): Promise<User> {
    return withAuthScope(this.repo.manager, 'user-id', user.id, (manager) =>
      manager.getRepository(User).save(user),
    );
  }
}
