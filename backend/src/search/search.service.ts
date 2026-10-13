import { TenantRepository, TenantRepositoryFactory } from '../core/tenant';
import { ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Issue } from '../issues/entities/issue.entity';
import { Project } from '../projects/entities/project.entity';
import { User } from '../users/entities/user.entity';
import { SearchAnalytics } from './entities/search-analytics.entity';
import {
  TENANT_CONTEXT_READER_TOKEN,
  type ITenantContextReader,
} from '../core/tenant';
import {
  PaginatedResponse,
  createPaginatedResponse,
} from '../releases/dto/paginated-response.dto';
import { SearchQueryDto } from './dto/search-query.dto';
import { TargetAuthorizationService } from '../core/auth/authorization/target-authorization.service';

export interface IssueHit {
  id: string;
  title: string;
  key: string;
  projectId: string;
}

export interface ProjectHit {
  id: string;
  name: string;
  key?: string;
}

export interface UserHit {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
}

export interface SearchResult {
  issues: PaginatedResponse<IssueHit>;
  projects: PaginatedResponse<ProjectHit>;
  users: PaginatedResponse<UserHit>;
}

@Injectable()
export class SearchService {
  private readonly issuesRepo: TenantRepository<Issue>;
  private readonly projectsRepo: TenantRepository<Project>;
  private readonly usersRepo: TenantRepository<User>;
  private readonly analyticsRepo: TenantRepository<SearchAnalytics>;
  private readonly logger = new Logger(SearchService.name);

  constructor(
    @InjectRepository(Issue)
    issuesRepo: Repository<Issue>,
    @InjectRepository(Project)
    projectsRepo: Repository<Project>,
    @InjectRepository(User)
    usersRepo: Repository<User>,
    @InjectRepository(SearchAnalytics)
    analyticsRepo: Repository<SearchAnalytics>,
    @Inject(TENANT_CONTEXT_READER_TOKEN)
    private readonly tenantContext: ITenantContextReader,
    tenantRepositoryFactory: TenantRepositoryFactory,
    private readonly authorization: TargetAuthorizationService,
  ) {
    this.issuesRepo = tenantRepositoryFactory.create(
      issuesRepo,
      'organizationId',
    );
    this.projectsRepo = tenantRepositoryFactory.create(
      projectsRepo,
      'organizationId',
    );
    this.usersRepo = tenantRepositoryFactory.create(
      usersRepo,
      'organizationId',
    );
    this.analyticsRepo = tenantRepositoryFactory.create(
      analyticsRepo,
      'organizationId',
    );
  }

  async search(dto: SearchQueryDto, userId: string): Promise<SearchResult> {
    const { q, page, limit } = dto;
    const skip = (page - 1) * limit;

    // SECURITY: Get tenant ID from request context.
    const organizationId = this.tenantContext.getTenantId();
    if (!organizationId) {
      throw new ForbiddenException('Organization context required for search');
    }
    const actor = await this.authorization.currentActor(userId);
    const [issueProjects, visibleProjects] = await Promise.all([
      this.authorization.authorizedProjects('issues:view', userId),
      this.authorization.authorizedProjects('projects:view', userId),
    ]);

    // Sanitize query for tsquery (escape PostgreSQL FTS operators).
    const sanitizedQuery = q.replace(/[&|!():*]/g, ' ').trim();
    if (!sanitizedQuery) {
      return {
        issues: createPaginatedResponse<IssueHit>([], page, limit, 0),
        projects: createPaginatedResponse<ProjectHit>([], page, limit, 0),
        users: createPaginatedResponse<UserHit>([], page, limit, 0),
      };
    }

    // Query the current authorized set; old cache/index snapshots are not authority.

    // Escape ILIKE wildcards in user-controlled input.
    const ilikeQuery = `%${sanitizedQuery.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

    // Parallelize all three counts+rows for latency.
    const [
      [issueRows, issueTotal],
      [projectRows, projectTotal],
      [userRows, userTotal],
    ] = await Promise.all([
      // Issues — TSVECTOR FTS with rank ordering, scoped to org via project FK.
      this.issuesRepo
        .createQueryBuilder('issue')
        .innerJoin('issue.project', 'project')
        .where('project.organizationId = :organizationId', { organizationId })
        .andWhere(
          issueProjects.length
            ? 'issue.projectId IN (:...issueProjects)'
            : '1=0',
          { issueProjects },
        )
        .andWhere('project.deletedAt IS NULL')
        .andWhere('issue.isArchived = false')
        .andWhere(
          'issue."searchVector" @@ plainto_tsquery(\'english\', :query)',
          {
            query: sanitizedQuery,
          },
        )
        .orderBy(
          'ts_rank(issue."searchVector", plainto_tsquery(\'english\', :query))',
          'DESC',
        )
        .select(['issue.id', 'issue.title', 'issue.projectId', 'issue.number'])
        .addOrderBy('issue.id', 'ASC')
        .offset(skip)
        .limit(limit)
        .getManyAndCount(),

      // Projects — direct tenant FK on the entity.
      this.projectsRepo
        .createQueryBuilder('project')
        .where('project.organizationId = :organizationId', { organizationId })
        .andWhere(
          visibleProjects.length
            ? 'project.id IN (:...visibleProjects)'
            : '1=0',
          { visibleProjects },
        )
        .andWhere('project.deletedAt IS NULL')
        .andWhere('project.name ILIKE :ilike', { ilike: ilikeQuery })
        .orderBy('project.name', 'ASC')
        .select(['project.id', 'project.name', 'project.key'])
        .skip(skip)
        .take(limit)
        .getManyAndCount(),

      // Users — STRICT tenant isolation via organizationId FK on user.
      // Searches both name and email, scoped to the caller's organization.
      this.usersRepo
        .createQueryBuilder('user')
        .where('user.organizationId = :organizationId', { organizationId })
        .andWhere('user.isActive = :isActive', { isActive: true })
        .andWhere('user.id = :actorId', { actorId: actor.id })
        .andWhere('(user.name ILIKE :ilike OR user.email ILIKE :ilike)', {
          ilike: ilikeQuery,
        })
        .orderBy('user.name', 'ASC')
        .select(['user.id', 'user.name', 'user.email', 'user.avatarUrl'])
        .skip(skip)
        .take(limit)
        .getManyAndCount(),
    ]);

    const issues: IssueHit[] = issueRows.map((i) => ({
      id: i.id,
      title: i.title,
      key: `${i.projectId?.substring(0, 4) || 'PROJ'}-${i.number || i.id.substring(0, 4)}`,
      projectId: i.projectId,
    }));

    const projects: ProjectHit[] = projectRows.map((p) => ({
      id: p.id,
      name: p.name,
      key: p.key,
    }));

    const users: UserHit[] = userRows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      avatarUrl: u.avatarUrl,
    }));

    const result: SearchResult = {
      issues: createPaginatedResponse(issues, page, limit, issueTotal),
      projects: createPaginatedResponse(projects, page, limit, projectTotal),
      users: createPaginatedResponse(users, page, limit, userTotal),
    };

    const [currentIssueProjects, currentProjects] = await Promise.all([
      this.authorization.authorizedProjects('issues:view', userId),
      this.authorization.authorizedProjects('projects:view', userId),
    ]);
    if (
      JSON.stringify(issueProjects) !== JSON.stringify(currentIssueProjects) ||
      JSON.stringify(visibleProjects) !== JSON.stringify(currentProjects)
    )
      throw new ForbiddenException(
        'Search authority changed during preparation',
      );
    for (const row of issueRows)
      await this.authorization.authorize(
        'issues:view',
        [
          { kind: 'project', id: row.projectId },
          { kind: 'issue', id: row.id, requireActive: true },
        ],
        userId,
      );
    for (const row of projectRows)
      await this.authorization.authorize(
        'projects:view',
        [{ kind: 'project', id: row.id }],
        userId,
      );
    await this.authorization.currentActor(userId);

    // Fire-and-forget analytics — must NOT block the HTTP response.
    this.trackSearchAnalytics(
      sanitizedQuery,
      issueTotal + projectTotal + userTotal,
      userId,
      organizationId,
    );

    return result;
  }

  /**
   * Records a search event for product analytics.
   *
   * Intentionally non-blocking: callers MUST NOT await this method.
   * Errors are swallowed (logged only) so analytics failures cannot
   * degrade the user-facing search response.
   */
  private trackSearchAnalytics(
    query: string,
    resultCount: number,
    userId: string,
    orgId: string,
  ): void {
    this.analyticsRepo
      .insert({ query, resultCount, userId, orgId })
      .catch((err: Error) =>
        this.logger.warn(
          `Failed to record search analytics for org ${orgId}: ${err.message}`,
        ),
      );
  }
}
