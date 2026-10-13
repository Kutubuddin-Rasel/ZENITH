import { Injectable } from '@nestjs/common';
import { TargetAuthorizationService } from '../../core/auth/authorization/target-authorization.service';
import { NotImplementedException } from '@nestjs/common';
import { requireApprovedAi } from '../../ai/policy/ai-data-policy';
import { DocumentSegment } from '../entities/document-segment.entity';

@Injectable()
export class RetrievalService {
  constructor(private readonly authorization: TargetAuthorizationService) {}

  async query(
    projectId: string,
    _text: string,
    _limit = 5,
  ): Promise<DocumentSegment[]> {
    await this.authorization.authorize('projects:view', [
      { kind: 'project', id: projectId },
    ]);
    requireApprovedAi();
    throw new NotImplementedException(
      'AI_UNAVAILABLE: D-14 approval is pending',
    );
  }

  /** Local ownership validation; this does not enable private RAG retrieval. */
  async validateSources(
    projectId: string,
    documentId: string,
    segmentIds: string[],
  ): Promise<void> {
    await this.authorization.authorize('projects:view', [
      { kind: 'project', id: projectId },
      { kind: 'document', id: documentId },
      ...segmentIds.map((id) => ({ kind: 'document-segment' as const, id })),
    ]);
  }
}
