import { TargetAuthorizationService } from '../../core/auth/authorization/target-authorization.service';
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  NotImplementedException,
} from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { DataSource } from 'typeorm';

import { ENTITY_CACHE_TOKEN } from '../../cache/constants/cache.tokens';
import type { IEntityCache } from '../../cache/interfaces/cache.interfaces';
import { ProjectRepository } from '../../database/repositories/project.repository';
import {
  TENANT_CONTEXT_READER_TOKEN,
  type ITenantContextReader,
} from '../../core/tenant';

import {
  AUDIT_LOG_WRITER_TOKEN,
  PROJECT_QUERY_TOKEN,
} from '../constants/projects.tokens';
import { Project } from '../entities/project.entity';
import type {
  CreateProjectCommand,
  IAuditLogWriter,
  IProjectCommand,
  IProjectQuery,
  ProjectSummary,
  UpdateProjectCommand,
} from '../interfaces/projects.interfaces';

/**
 * Creates a fresh project and canonical owner membership in one transaction.
 * Template bootstrap is unavailable until every seeding participant shares it.
 * Ordinary telemetry and cache invalidation follow committed writes.
 */
@Injectable()
export class ProjectCommandService implements IProjectCommand {
  private readonly logger = new Logger(ProjectCommandService.name);

  constructor(
    private readonly projects: ProjectRepository,
    @Inject(PROJECT_QUERY_TOKEN)
    private readonly projectQuery: IProjectQuery,
    @Inject(ENTITY_CACHE_TOKEN)
    private readonly entityCache: IEntityCache,
    @Inject(AUDIT_LOG_WRITER_TOKEN)
    private readonly auditWriter: IAuditLogWriter,
    private readonly dataSource: DataSource,
    private readonly cls: ClsService,
    @Inject(TENANT_CONTEXT_READER_TOKEN)
    private readonly tenantContext: ITenantContextReader,
    private readonly authorization: TargetAuthorizationService,
  ) {}

  // ---------------------------------------------------------------------------
  // create — transactional
  // ---------------------------------------------------------------------------

  async create(command: CreateProjectCommand): Promise<ProjectSummary> {
    const actor = await this.authorization.currentActor(command.actorUserId);
    if (command.templateId) {
      throw new NotImplementedException(
        'PROJECT_TEMPLATE_CREATION_UNAVAILABLE: template seeding requires one transaction across all participants',
      );
    }
    const organizationId = actor.organizationId;
    const leadUserId = command.leadUserId ?? command.actorUserId;

    let saved: Project;
    try {
      saved = await this.dataSource.transaction(async (manager) => {
        const persisted = await this.projects.createWithMembers(
          {
            name: command.name,
            key: command.key,
            description: command.description,
            actorUserId: actor.id,
            leadUserId,
          },
          manager,
        );

        return persisted;
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new BadRequestException(
          'Project name or key might already exist',
        );
      }
      this.logger.error(
        `Project creation failed for "${command.key}": ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw error;
    }

    await this.auditWriter.log({
      tenantId: organizationId ?? 'unknown',
      actorId: command.actorUserId,
      resourceType: 'Project',
      resourceId: saved.id,
      actionType: 'CREATE',
      action: 'PROJECT_CREATED',
      projectId: saved.id,
      severity: 'MEDIUM',
      metadata: {
        projectName: saved.name,
        projectKey: saved.key,
        templateId: command.templateId,
        projectLeadId: leadUserId,
      },
    });

    return this.toSummary(saved);
  }

  // ---------------------------------------------------------------------------
  // update / archive / remove
  // ---------------------------------------------------------------------------

  async update(
    projectId: string,
    patch: UpdateProjectCommand,
  ): Promise<ProjectSummary> {
    await this.authorization.authorize('projects:update', [
      { kind: 'project', id: projectId },
    ]);
    const summary = await this.projectQuery.findById(projectId);
    const entity = await this.projects.findById(projectId);
    if (!entity) {
      throw new NotFoundException('Project not found');
    }

    if (patch.name !== undefined) {
      entity.name = patch.name;
    }
    if (patch.description !== undefined) {
      entity.description = patch.description;
    }

    let saved: Project;
    try {
      saved = await this.projects.save(entity);
    } catch {
      throw new BadRequestException(
        'Failed to update project (possible conflict)',
      );
    }

    await this.entityCache.invalidateProjectCache(projectId);

    await this.auditWriter.log({
      tenantId: summary.organizationId ?? 'unknown',
      actorId: this.tenantContext.getActorId?.() ?? '',
      resourceType: 'Project',
      resourceId: projectId,
      actionType: 'UPDATE',
      action: 'PROJECT_UPDATED',
      projectId,
      severity: 'LOW',
      metadata: {
        projectName: saved.name,
        fieldsChanged: Object.keys(patch),
      },
    });

    return this.toSummary(saved);
  }

  async archive(projectId: string): Promise<ProjectSummary> {
    await this.authorization.authorize('projects:update', [
      { kind: 'project', id: projectId },
    ]);
    const entity = await this.projects.findById(projectId);
    if (!entity) {
      throw new NotFoundException('Project not found');
    }
    entity.isArchived = true;
    const saved = await this.projects.save(entity);
    await this.entityCache.invalidateProjectCache(projectId);
    return this.toSummary(saved);
  }

  async remove(projectId: string): Promise<void> {
    await this.authorization.authorize('projects:delete', [
      { kind: 'project', id: projectId },
    ]);
    const summary = await this.projectQuery.findById(projectId);
    const entity = await this.projects.findById(projectId);
    if (!entity) {
      throw new NotFoundException('Project not found');
    }

    await this.projects.remove(entity);

    await this.auditWriter.log({
      tenantId: summary.organizationId ?? 'unknown',
      actorId: this.tenantContext.getActorId?.() ?? '',
      resourceType: 'Project',
      resourceId: projectId,
      actionType: 'DELETE',
      action: 'PROJECT_DELETED',
      projectId,
      severity: 'HIGH',
      metadata: {
        projectName: summary.name,
      },
    });

    await this.entityCache.invalidateProjectCache(projectId);
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private toSummary(project: Project): ProjectSummary {
    return {
      id: project.id,
      name: project.name,
      key: project.key,
      description: project.description ?? null,
      templateId: project.templateId ?? null,
      isArchived: project.isArchived,
      organizationId: project.organizationId ?? null,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    };
  }

  private isUniqueViolation(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }
    const driverError = error as {
      code?: string;
      driverError?: { code?: string };
    };
    if (driverError.code === '23505') {
      return true;
    }
    if (driverError.driverError?.code === '23505') {
      return true;
    }
    return false;
  }

  private safeClsGet(key: string): string | undefined {
    try {
      const value = this.cls.get<string>(key);
      return value || undefined;
    } catch {
      return undefined;
    }
  }
}
