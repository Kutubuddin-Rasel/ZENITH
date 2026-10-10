import {
  TenantRepository,
  TenantRepositoryFactory,
} from '../../../core/tenant';
import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import {
  TENANT_CONTEXT_READER_TOKEN,
  type ITenantContextReader,
} from '../../../core/tenant';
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

import { Project } from '../../../projects/entities/project.entity';
import { ProjectRepository } from '../project.repository';
import { mergeWhere } from './where-merge.helper';

/**
 * TypeORM-backed Project repository.
 *
 * Project is the ONLY Tier-1 aggregate with `@DeleteDateColumn` — `softRemove`
 * and `restore` set/clear `deletedAt` automatically.
 *
 * INTERNAL ONLY. Not exported from `DatabaseModule`.
 */
@Injectable()
export class TypeOrmProjectRepository extends ProjectRepository {
  private readonly repo: TenantRepository<Project>;
  constructor(
    @InjectRepository(Project)
    private readonly sourceRepo: Repository<Project>,
    private readonly tenantRepositoryFactory: TenantRepositoryFactory,
    @Inject(TENANT_CONTEXT_READER_TOKEN)
    private readonly tenant: ITenantContextReader,
  ) {
    super();
    this.repo = tenantRepositoryFactory.create(sourceRepo, 'organizationId');
  }

  async createWithMembers(
    command: {
      name: string;
      key: string;
      description?: string;
      actorUserId: string;
      leadUserId: string;
    },
    manager: EntityManager,
  ): Promise<Project> {
    const organizationId = this.tenant.getTenantId();
    if (
      !organizationId ||
      this.tenant.isBypassEnabled() ||
      command.actorUserId !== this.tenant.getActorId?.() ||
      manager.connection !== this.sourceRepo.manager.connection ||
      !manager.queryRunner?.isTransactionActive
    ) {
      throw new ForbiddenException(
        'Trusted project creation transaction is required',
      );
    }
    const users: Array<{ id: string }> = await manager.query(
      'SELECT id FROM users WHERE id=ANY($1::uuid[]) AND "organizationId"=$2 AND "isActive"=true FOR SHARE',
      [[...new Set([command.actorUserId, command.leadUserId])], organizationId],
    );
    if (
      users.length !== new Set([command.actorUserId, command.leadUserId]).size
    )
      throw new ForbiddenException(
        'Project owners must be current organization users',
      );
    const roles: Array<{ id: string }> = await manager.query(
      'SELECT id FROM roles WHERE "isSystemRole"=true AND "organizationId" IS NULL AND "legacyEnumValue"=$1',
      ['ProjectLead'],
    );
    if (roles.length !== 1)
      throw new ForbiddenException(
        'Canonical project lead role is unavailable',
      );
    const id = uuidv4();
    // INSERT cannot be used to bootstrap authority on an existing project.
    await manager.query(
      'INSERT INTO projects (id,name,key,description,"organizationId") VALUES ($1,$2,$3,$4,$5)',
      [
        id,
        command.name,
        command.key,
        command.description ?? null,
        organizationId,
      ],
    );
    await manager.query(
      'INSERT INTO project_members ("projectId","userId","roleName","roleId") VALUES ($1,$2,$3,$4)',
      [id, command.leadUserId, 'ProjectLead', roles[0].id],
    );
    if (command.actorUserId !== command.leadUserId) {
      await manager.query(
        'INSERT INTO project_members ("projectId","userId","roleName","roleId") VALUES ($1,$2,$3,NULL)',
        [id, command.actorUserId, 'Member'],
      );
    }
    const saved = await this.tenantRepositoryFactory
      .create(manager.getRepository(Project), 'organizationId')
      .findOne({ where: { id } });
    if (!saved) throw new ForbiddenException('Created project is unavailable');
    return saved;
  }

  findById(id: string): Promise<Project | null> {
    return this.repo.findOne({
      where: { id } as FindOptionsWhere<Project>,
    });
  }

  findOne(options: FindOneOptions<Project>): Promise<Project | null> {
    return this.repo.findOne(options);
  }

  findMany(options?: FindManyOptions<Project>): Promise<Project[]> {
    return this.repo.find(options);
  }

  findAndCount(
    options?: FindManyOptions<Project>,
  ): Promise<[Project[], number]> {
    return this.repo.findAndCount(options);
  }

  findByKey(key: string): Promise<Project | null> {
    return this.repo.findOne({
      where: { key } as FindOptionsWhere<Project>,
    });
  }

  findByOrganization(
    organizationId: string,
    options?: FindManyOptions<Project>,
  ): Promise<Project[]> {
    return this.repo.find({
      ...options,
      where: mergeWhere<Project>(options?.where, { organizationId }),
    });
  }

  findForMember(userId: string, organizationId: string): Promise<Project[]> {
    return this.repo
      .createQueryBuilder('project')
      .innerJoin(
        'project_members',
        'pm',
        'pm.projectId = project.id AND pm.userId = :userId',
        { userId },
      )
      .where('project.isArchived = false')
      .andWhere('project.organizationId = :organizationId', { organizationId })
      .getMany();
  }

  count(where?: FindOptionsWhere<Project>): Promise<number> {
    return this.repo.count({ where });
  }

  exists(where: FindOptionsWhere<Project>): Promise<boolean> {
    return this.repo.exists({ where });
  }

  create(data: DeepPartial<Project>): Project {
    return this.repo.create(data);
  }

  save(data: DeepPartial<Project>, options?: SaveOptions): Promise<Project> {
    return this.repo.save(data, options);
  }

  saveMany(
    data: DeepPartial<Project>[],
    options?: SaveOptions,
  ): Promise<Project[]> {
    return this.repo.save(data, options);
  }

  async update(
    id: string,
    patch: QueryDeepPartialEntity<Project>,
  ): Promise<void> {
    await this.repo.update(id, patch);
  }

  remove(entity: Project): Promise<Project> {
    return this.repo.remove(entity);
  }

  softRemove(entity: Project): Promise<Project> {
    return this.repo.softRemove(entity);
  }

  async restore(id: string): Promise<void> {
    await this.repo.restore(id);
  }
}
