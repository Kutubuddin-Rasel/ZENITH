import { TenantRepositoryFactory } from '../../../core/tenant';
import { withAuthScope } from '../../tenant-auth-scope';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Brackets,
  DeepPartial,
  FindManyOptions,
  FindOneOptions,
  FindOptionsWhere,
  Repository,
  SaveOptions,
} from 'typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';

import { User } from '../../../users/entities/user.entity';
import {
  UserMembershipProjectRef,
  UserSearchRow,
  UserWithMemberships,
} from '../../interfaces/repository.interfaces';
import { UserRepository } from '../user.repository';

interface RawMembershipRow {
  user_id: string;
  user_name: string;
  user_email: string;
  user_avatarUrl: string;
  user_isActive: boolean;
  user_isSuperAdmin: boolean;
  user_defaultRole: string;
  pm_projectId: string | null;
  pm_roleName: string | null;
  project_id: string | null;
  project_name: string | null;
  project_key: string | null;
}

/**
 * TypeORM-backed User repository.
 *
 * INTERNAL ONLY. Not exported from `DatabaseModule`.
 */
@Injectable()
export class TypeOrmUserRepository extends UserRepository {
  constructor(
    @InjectRepository(User)
    private readonly repo: Repository<User>,
    private readonly tenantRepositoryFactory: TenantRepositoryFactory,
  ) {
    super();
  }

  findById(id: string): Promise<User | null> {
    return this.findOne({
      where: { id } as FindOptionsWhere<User>,
    });
  }

  findOne(options: FindOneOptions<User>): Promise<User | null> {
    return this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .findOne(options);
  }

  findMany(options?: FindManyOptions<User>): Promise<User[]> {
    return this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .find(options);
  }

  findAndCount(options?: FindManyOptions<User>): Promise<[User[], number]> {
    return this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .findAndCount(options);
  }

  findByEmail(email: string): Promise<User | null> {
    return this.findOne({
      where: { email } as FindOptionsWhere<User>,
    });
  }

  async updateEmailVerification(
    token: string,
    verified: boolean,
  ): Promise<void> {
    await withAuthScope(
      this.repo.manager,
      'verification-token',
      token,
      (manager) =>
        manager.getRepository(User).update(
          { emailVerificationToken: token },
          {
            emailVerified: verified,
            emailVerificationToken: null,
            emailVerificationExpiry: null,
          },
        ),
    );
  }

  async rotatePassword(
    id: string,
    expectedVersion: number,
    passwordHash: string,
  ): Promise<boolean> {
    const result = await this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .update(
        { id, passwordVersion: expectedVersion },
        { passwordHash, passwordVersion: (expectedVersion || 1) + 1 },
      );
    return result.affected === 1;
  }

  findByVerificationToken(token: string): Promise<User | null> {
    return withAuthScope(
      this.repo.manager,
      'verification-token',
      token,
      (manager) =>
        manager
          .getRepository(User)
          .createQueryBuilder('user')
          .addSelect('user.emailVerificationToken')
          .where('user.emailVerificationToken = :token', { token })
          .getOne(),
    );
  }

  async searchUsers(
    term: string,
    excludeProjectId?: string,
    organizationId?: string,
  ): Promise<UserSearchRow[]> {
    const qb = this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .createQueryBuilder('user')
      .select(['user.id', 'user.name', 'user.email', 'user.defaultRole'])
      .where(
        new Brackets((b) => {
          b.where('user.name ILIKE :term', { term: `%${term}%` }).orWhere(
            'user.email ILIKE :term',
            { term: `%${term}%` },
          );
        }),
      );

    if (organizationId) {
      qb.andWhere('user.organizationId = :organizationId', {
        organizationId,
      });
    }

    if (excludeProjectId) {
      qb.leftJoin(
        'project_members',
        'excluded_member',
        'excluded_member.userId = user.id AND excluded_member.projectId = :excludedProjectId',
        { excludedProjectId: excludeProjectId },
      ).andWhere('excluded_member.id IS NULL');
    }

    const rows = await qb.take(10).getMany();
    return rows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      defaultRole: u.defaultRole,
    }));
  }

  async findAllWithMemberships(
    organizationId?: string,
  ): Promise<UserWithMemberships[]> {
    const qb = this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .createQueryBuilder('user')
      .leftJoinAndSelect('project_members', 'pm', 'pm.userId = user.id')
      .leftJoinAndSelect('pm.project', 'project')
      .select([
        'user.id',
        'user.name',
        'user.email',
        'user.avatarUrl',
        'user.isActive',
        'user.isSuperAdmin',
        'user.defaultRole',
        'pm.projectId',
        'pm.roleName',
        'project.id',
        'project.name',
        'project.key',
      ]);

    if (organizationId) {
      qb.where('user.organizationId = :organizationId', { organizationId });
    }

    const rawResults = await qb.getRawMany<RawMembershipRow>();
    const usersMap = new Map<string, UserWithMemberships>();

    for (const row of rawResults) {
      if (!usersMap.has(row.user_id)) {
        usersMap.set(row.user_id, {
          id: row.user_id,
          name: row.user_name,
          email: row.user_email,
          avatarUrl: row.user_avatarUrl,
          isActive: row.user_isActive,
          isSuperAdmin: row.user_isSuperAdmin,
          defaultRole: row.user_defaultRole,
          projectMemberships: [],
        });
      }

      if (row.pm_projectId) {
        const membership: UserMembershipProjectRef = {
          projectId: row.pm_projectId,
          projectName: row.project_name,
          projectKey: row.project_key,
          roleName: row.pm_roleName,
        };
        usersMap.get(row.user_id)!.projectMemberships.push(membership);
      }
    }

    return Array.from(usersMap.values());
  }

  async findUnassigned(organizationId?: string): Promise<UserSearchRow[]> {
    const qb = this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .createQueryBuilder('user')
      .leftJoin('project_members', 'pm', 'pm.userId = user.id')
      .where('pm.userId IS NULL')
      .select(['user.id', 'user.name', 'user.email', 'user.defaultRole']);

    if (organizationId) {
      qb.andWhere('user.organizationId = :organizationId', {
        organizationId,
      });
    }

    const rows = await qb.getMany();
    return rows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      defaultRole: u.defaultRole,
    }));
  }

  count(where?: FindOptionsWhere<User>): Promise<number> {
    return this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .count({ where });
  }

  exists(where: FindOptionsWhere<User>): Promise<boolean> {
    return this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .exists({ where });
  }

  create(data: DeepPartial<User>): User {
    return this.repo.create(data);
  }

  save(data: DeepPartial<User>, options?: SaveOptions): Promise<User> {
    return this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .save(data, options);
  }

  saveMany(data: DeepPartial<User>[], options?: SaveOptions): Promise<User[]> {
    return this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .save(data, options);
  }

  async update(id: string, patch: QueryDeepPartialEntity<User>): Promise<void> {
    await this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .update(id, patch);
  }

  remove(entity: User): Promise<User> {
    return this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .remove(entity);
  }

  softRemove(entity: User): Promise<User> {
    return this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .softRemove(entity);
  }

  async restore(id: string): Promise<void> {
    await this.tenantRepositoryFactory
      .create(this.repo, 'organizationId')
      .restore(id);
  }
}
