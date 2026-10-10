import {
  TenantRepository,
  TenantRepositoryFactory,
} from '../../../core/tenant';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DeepPartial,
  EntityManager,
  FindManyOptions,
  FindOneOptions,
  FindOptionsWhere,
  Repository,
  SaveOptions,
} from 'typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';

import { ProjectSecurityPolicy } from '../../../projects/entities/project-security-policy.entity';
import type { UpdateSecurityPolicyPatch } from '../../../projects/interfaces/projects.interfaces';
import { ProjectSecurityPolicyRepository } from '../project-security-policy.repository';

/**
 * TypeORM-backed `ProjectSecurityPolicy` repository.
 *
 * INTERNAL ONLY. Not exported from `DatabaseModule` — consumers
 * depend on the abstract `ProjectSecurityPolicyRepository` token
 * (DIP).
 *
 * No `@DeleteDateColumn` on `ProjectSecurityPolicy`: `softRemove`
 * and `restore` delegate to the underlying repo and will throw at
 * runtime if invoked. The abstract jsdoc warns against calling them.
 */
@Injectable()
export class TypeOrmProjectSecurityPolicyRepository extends ProjectSecurityPolicyRepository {
  private readonly repo: TenantRepository<ProjectSecurityPolicy>;
  constructor(
    @InjectRepository(ProjectSecurityPolicy)
    repo: Repository<ProjectSecurityPolicy>,
    private readonly tenantRepositoryFactory: TenantRepositoryFactory,
  ) {
    super();
    this.repo = tenantRepositoryFactory.create(repo, 'organizationId');
  }

  async applyPatch(
    projectId: string,
    patch: UpdateSecurityPolicyPatch,
    updatedById: string,
  ): Promise<ProjectSecurityPolicy> {
    await this.repo.upsert({ projectId, ...patch, updatedById }, ['projectId']);
    const policy = await this.findByProject(projectId);
    if (!policy)
      throw new ServiceUnavailableException(
        'Security policy update unavailable',
      );
    policy.blockedCountries ??= [];
    return policy;
  }

  findByProject(
    projectId: string,
    manager?: EntityManager,
  ): Promise<ProjectSecurityPolicy | null> {
    const repo = manager
      ? this.tenantRepositoryFactory.create(
          manager.getRepository(ProjectSecurityPolicy),
          'organizationId',
        )
      : this.repo;
    return repo.findOne({ where: { projectId } });
  }

  findById(id: string): Promise<ProjectSecurityPolicy | null> {
    return this.repo.findOne({
      where: { id } as FindOptionsWhere<ProjectSecurityPolicy>,
    });
  }

  findOne(
    options: FindOneOptions<ProjectSecurityPolicy>,
  ): Promise<ProjectSecurityPolicy | null> {
    return this.repo.findOne(options);
  }

  findMany(
    options?: FindManyOptions<ProjectSecurityPolicy>,
  ): Promise<ProjectSecurityPolicy[]> {
    return this.repo.find(options);
  }

  findAndCount(
    options?: FindManyOptions<ProjectSecurityPolicy>,
  ): Promise<[ProjectSecurityPolicy[], number]> {
    return this.repo.findAndCount(options);
  }

  count(where?: FindOptionsWhere<ProjectSecurityPolicy>): Promise<number> {
    return this.repo.count({ where });
  }

  exists(where: FindOptionsWhere<ProjectSecurityPolicy>): Promise<boolean> {
    return this.repo.exists({ where });
  }

  create(data: DeepPartial<ProjectSecurityPolicy>): ProjectSecurityPolicy {
    return this.repo.create(data);
  }

  save(
    data: DeepPartial<ProjectSecurityPolicy>,
    options?: SaveOptions,
  ): Promise<ProjectSecurityPolicy> {
    return this.repo.save(data, options);
  }

  saveMany(
    data: DeepPartial<ProjectSecurityPolicy>[],
    options?: SaveOptions,
  ): Promise<ProjectSecurityPolicy[]> {
    return this.repo.save(data, options);
  }

  async update(
    id: string,
    patch: QueryDeepPartialEntity<ProjectSecurityPolicy>,
  ): Promise<void> {
    await this.repo.update(id, patch);
  }

  remove(entity: ProjectSecurityPolicy): Promise<ProjectSecurityPolicy> {
    return this.repo.remove(entity);
  }

  softRemove(entity: ProjectSecurityPolicy): Promise<ProjectSecurityPolicy> {
    return this.repo.softRemove(entity);
  }

  async restore(id: string): Promise<void> {
    await this.repo.restore(id);
  }
}
