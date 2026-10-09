import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../../users/entities/user.entity';
import { ISessionUserLookup } from '../abstract/session-store.repository';
import {
  TenantRepository,
  TenantRepositoryFactory,
} from '../../../core/tenant';

/**
 * TypeORM-backed {@link ISessionUserLookup}. Replaces the direct
 * `Repository<User>` injection that previously lived in SessionService,
 * keeping the user-existence check inside the module's persistence layer.
 */
@Injectable()
export class PostgresSessionUserLookupRepository extends ISessionUserLookup {
  private readonly userRepo: TenantRepository<User>;

  constructor(
    @InjectRepository(User)
    userRepo: Repository<User>,
    tenantRepositoryFactory: TenantRepositoryFactory,
  ) {
    super();
    this.userRepo = tenantRepositoryFactory.create(userRepo, 'organizationId');
  }

  async userExists(userId: string): Promise<boolean> {
    const count = await this.userRepo.count({ where: { id: userId } });
    return count > 0;
  }
}
