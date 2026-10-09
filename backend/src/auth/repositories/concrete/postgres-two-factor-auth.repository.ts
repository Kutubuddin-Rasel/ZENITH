import { withAuthScope } from '../../../database/tenant-auth-scope';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { TwoFactorAuth } from '../../entities/two-factor-auth.entity';
import { TwoFactorAuthRepository } from '../abstract/two-factor-auth.repository.abstract';

/**
 * Step 2 — Concrete TypeORM implementation of the `TwoFactorAuthRepository`
 * DIP token. All TypeORM imports (`@InjectRepository`, `Repository`) are
 * confined to this file.
 */
@Injectable()
export class PostgresTwoFactorAuthRepository implements TwoFactorAuthRepository {
  constructor(
    @InjectRepository(TwoFactorAuth)
    private readonly repo: Repository<TwoFactorAuth>,
  ) {}

  findByUserId(userId: string): Promise<TwoFactorAuth | null> {
    return withAuthScope(this.repo.manager, 'user-id', userId, (manager) =>
      manager.getRepository(TwoFactorAuth).findOne({ where: { userId } }),
    );
  }

  findEnabledByUserId(userId: string): Promise<TwoFactorAuth | null> {
    return withAuthScope(this.repo.manager, 'user-id', userId, (manager) =>
      manager
        .getRepository(TwoFactorAuth)
        .findOne({ where: { userId, isEnabled: true } }),
    );
  }

  create(seed: Partial<TwoFactorAuth>): TwoFactorAuth {
    return this.repo.create(seed);
  }

  save(tfa: TwoFactorAuth): Promise<TwoFactorAuth> {
    return withAuthScope(this.repo.manager, 'user-id', tfa.userId, (manager) =>
      manager.getRepository(TwoFactorAuth).save(tfa),
    );
  }

  async remove(tfa: TwoFactorAuth): Promise<void> {
    await withAuthScope(this.repo.manager, 'user-id', tfa.userId, (manager) =>
      manager.getRepository(TwoFactorAuth).remove(tfa),
    );
  }
}
