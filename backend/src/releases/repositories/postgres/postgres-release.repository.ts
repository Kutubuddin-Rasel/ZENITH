import {
  TenantRepository,
  TenantRepositoryFactory,
} from '../../../core/tenant';
// src/releases/repositories/postgres/postgres-release.repository.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Release } from '../../entities/release.entity';
import { IssueRelease } from '../../entities/issue-release.entity';
import { ReleaseAttachment } from '../../entities/release-attachment.entity';
import type {
  IReleaseRepository,
  ReleaseListCriteria,
} from '../../interfaces/releases.interfaces';

/**
 * Postgres Release Repository.
 *
 * The ONLY class — inside or outside the releases module — that owns TypeORM's
 * `Repository<Release>`, `Repository<IssueRelease>`, and
 * `Repository<ReleaseAttachment>`. Every domain service depends on
 * `IReleaseRepository` via `RELEASE_REPOSITORY_TOKEN`, so the ORM and
 * transaction strategy can be swapped without touching business logic, and the
 * SRP rule "no QueryBuilders in services" is enforced (the pagination builder
 * relocated here from the god class).
 *
 * EntityManager-passthrough: each write resolves its working repository as
 * `manager ? this.tenantRepositoryFactory.create(manager.getRepository(X), 'organizationId') : this.<repo>`, so when a command service
 * supplies its `transaction(manager => …)` it joins that transaction; called
 * bare, it runs standalone (binary-compatible with the legacy non-tx paths).
 */
@Injectable()
export class PostgresReleaseRepository implements IReleaseRepository {
  private readonly relRepo: TenantRepository<Release>;
  private readonly linkRepo: TenantRepository<IssueRelease>;
  private readonly attachmentRepo: TenantRepository<ReleaseAttachment>;
  constructor(
    @InjectRepository(Release)
    relRepo: Repository<Release>,
    @InjectRepository(IssueRelease)
    linkRepo: Repository<IssueRelease>,
    @InjectRepository(ReleaseAttachment)
    attachmentRepo: Repository<ReleaseAttachment>,
    private readonly dataSource: DataSource,
    private readonly tenantRepositoryFactory: TenantRepositoryFactory,
  ) {
    this.relRepo = tenantRepositoryFactory.create(relRepo, 'organizationId');
    this.linkRepo = tenantRepositoryFactory.create(linkRepo, 'organizationId');
    this.attachmentRepo = tenantRepositoryFactory.create(
      attachmentRepo,
      'organizationId',
    );
  }

  // ---------------------------------------------------------------------------
  // Release
  // ---------------------------------------------------------------------------

  createRelease(data: Partial<Release>): Release {
    return this.relRepo.create(data);
  }

  saveRelease(release: Release, manager?: EntityManager): Promise<Release> {
    const repo = manager
      ? this.tenantRepositoryFactory.create(
          manager.getRepository(Release),
          'organizationId',
        )
      : this.relRepo;
    return repo.save(release);
  }

  async removeRelease(
    release: Release,
    manager?: EntityManager,
  ): Promise<void> {
    const repo = manager
      ? this.tenantRepositoryFactory.create(
          manager.getRepository(Release),
          'organizationId',
        )
      : this.relRepo;
    await repo.remove(release);
  }

  async findReleaseDetail(
    projectId: string,
    releaseId: string,
  ): Promise<Release | null> {
    const release = await this.relRepo.findOneBy({ id: releaseId, projectId });
    if (!release) return null;
    // Keep each scoped relation query shallow so TypeORM preserves its SQL aliases.
    release.issueLinks = await this.linkRepo.find({
      where: { releaseId },
      relations: ['issue'],
    });
    return release;
  }

  findAllReleases(projectId: string): Promise<Release[]> {
    return this.relRepo.find({
      where: { projectId },
      relations: ['issueLinks'],
      order: { createdAt: 'DESC' },
    });
  }

  findReleasesPaginated(
    projectId: string,
    criteria: ReleaseListCriteria,
  ): Promise<[Release[], number]> {
    const qb = this.relRepo
      .createQueryBuilder('release')
      .leftJoinAndSelect('release.issueLinks', 'issueLinks')
      .where('release.projectId = :projectId', { projectId });

    if (criteria.status) {
      qb.andWhere('release.status = :status', { status: criteria.status });
    }
    if (criteria.search) {
      qb.andWhere('release.name ILIKE :search', {
        search: `%${criteria.search}%`,
      });
    }

    qb.orderBy(`release.${criteria.sortBy}`, criteria.sortOrder)
      .addOrderBy('release.id', 'ASC') // deterministic tiebreaker for stable paging
      .skip(criteria.skip)
      .take(criteria.take);

    return qb.getManyAndCount();
  }

  async findVersionNames(projectId: string): Promise<string[]> {
    // Projected single-column read — feeds O(n) semver max-scan without
    // hydrating full entities or their issueLinks (DSA optimization).
    const rows = await this.relRepo.find({
      where: { projectId },
      select: { name: true },
    });
    return rows.map((r) => r.name);
  }

  // ---------------------------------------------------------------------------
  // IssueRelease (join)
  // ---------------------------------------------------------------------------

  findLinksByRelease(releaseId: string): Promise<IssueRelease[]> {
    return this.linkRepo.find({
      where: { releaseId },
      relations: ['issue', 'issue.assignee'],
    });
  }

  findLink(releaseId: string, issueId: string): Promise<IssueRelease | null> {
    return this.linkRepo.findOneBy({ releaseId, issueId });
  }

  createLink(releaseId: string, issueId: string): IssueRelease {
    return this.linkRepo.create({ releaseId, issueId });
  }

  saveLink(link: IssueRelease, manager?: EntityManager): Promise<IssueRelease> {
    const repo = manager
      ? this.tenantRepositoryFactory.create(
          manager.getRepository(IssueRelease),
          'organizationId',
        )
      : this.linkRepo;
    return repo.save(link);
  }

  async removeLink(link: IssueRelease, manager?: EntityManager): Promise<void> {
    const repo = manager
      ? this.tenantRepositoryFactory.create(
          manager.getRepository(IssueRelease),
          'organizationId',
        )
      : this.linkRepo;
    await repo.remove(link);
  }

  async insertLinks(
    rows: { releaseId: string; issueId: string }[],
    manager?: EntityManager,
  ): Promise<void> {
    if (rows.length === 0) return;
    const repo = manager
      ? this.tenantRepositoryFactory.create(
          manager.getRepository(IssueRelease),
          'organizationId',
        )
      : this.linkRepo;
    // Single multi-row INSERT — replaces the god class's per-issue await loop.
    await repo.insert(rows);
  }

  // ---------------------------------------------------------------------------
  // ReleaseAttachment
  // ---------------------------------------------------------------------------

  findAttachmentsByRelease(releaseId: string): Promise<ReleaseAttachment[]> {
    return this.attachmentRepo.find({
      where: { releaseId },
      relations: ['uploader'],
      order: { createdAt: 'DESC' },
    });
  }

  createAttachment(data: Partial<ReleaseAttachment>): ReleaseAttachment {
    return this.attachmentRepo.create(data);
  }

  saveAttachment(
    attachment: ReleaseAttachment,
    manager?: EntityManager,
  ): Promise<ReleaseAttachment> {
    const repo = manager
      ? this.tenantRepositoryFactory.create(
          manager.getRepository(ReleaseAttachment),
          'organizationId',
        )
      : this.attachmentRepo;
    return repo.save(attachment);
  }

  findAttachment(
    releaseId: string,
    attachmentId: string,
  ): Promise<ReleaseAttachment | null> {
    return this.attachmentRepo.findOneBy({ id: attachmentId, releaseId });
  }

  async removeAttachment(
    attachment: ReleaseAttachment,
    manager?: EntityManager,
  ): Promise<void> {
    const repo = manager
      ? this.tenantRepositoryFactory.create(
          manager.getRepository(ReleaseAttachment),
          'organizationId',
        )
      : this.attachmentRepo;
    await repo.remove(attachment);
  }

  // ---------------------------------------------------------------------------
  // Transaction boundary
  // ---------------------------------------------------------------------------

  transaction<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.dataSource.transaction(work);
  }
}
