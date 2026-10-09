import { TenantRepositoryFactory } from '../../core/tenant';
import { ForbiddenException } from '@nestjs/common';
import { Project } from '../../projects/entities/project.entity';
import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EmbeddingsService } from '../../ai/services/embeddings.service';
import { DocumentSegment } from '../entities/document-segment.entity';

@Injectable()
export class RetrievalService {
  private readonly logger = new Logger(RetrievalService.name);

  constructor(
    private readonly embeddingsService: EmbeddingsService,
    private readonly dataSource: DataSource,
    private readonly tenantRepositoryFactory: TenantRepositoryFactory,
  ) {}

  /**
   * Search for context relevant to the query.
   */
  async query(
    projectId: string,
    text: string,
    limit = 5,
  ): Promise<DocumentSegment[]> {
    this.logger.log(`Searching for context: "${text}" in project ${projectId}`);

    const tenant = this.tenantRepositoryFactory.getCurrentTenantId();
    const owned = await this.tenantRepositoryFactory
      .create(this.dataSource.getRepository(Project), 'organizationId')
      .findOneBy({ id: projectId });
    if (!owned) throw new ForbiddenException('Foreign or unavailable project');
    const embedding = await this.embeddingsService.create(text);
    if (!embedding || embedding.length === 0) {
      return [];
    }

    // Format embedding vector for Postgres
    const embeddingStr = `[${embedding.join(',')}]`;

    // The accepted schema stores float arrays; ownership follows the document's project.

    const results: DocumentSegment[] = (await this.dataSource.query(
      `
      SELECT ds.*, (ds.embedding::vector <-> $1::vector) as distance
      FROM document_segments ds
      JOIN documents d ON d.id = ds."documentId"
      JOIN projects p ON p.id = d."projectId"
      WHERE p.id = $2 AND p."organizationId" = $4
        AND ds.embedding IS NOT NULL
      ORDER BY distance ASC
      LIMIT $3
      `,
      [embeddingStr, projectId, limit, tenant],
    )) as unknown as DocumentSegment[];

    return results;
  }
}
