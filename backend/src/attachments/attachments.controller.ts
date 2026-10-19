// src/attachments/attachments.controller.ts
import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  UseGuards,
  Request,
  UploadedFile,
  UseInterceptors,
  Res,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Express, Response, Request as ExpressRequest } from 'express';
import {
  ATTACHMENT_COMMAND_TOKEN,
  ATTACHMENT_QUERY_TOKEN,
  FILE_STORAGE_PROVIDER,
} from './constants/attachments.tokens';
import type {
  AttachmentContext,
  IAttachmentCommand,
  IAttachmentQuery,
  IStoragePort,
} from './interfaces/attachments.interfaces';
import {
  FileContentService,
  assertNotCancelled,
} from './services/file-content.service';
import {
  attachmentResponse,
  attachmentHistoryResponse,
} from './dto/attachment-response.dto';
import { Readable } from 'node:stream';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../core/auth/guards/permissions.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { JwtRequestUser } from '../auth/types/jwt-request-user.interface';
import { StatefulCsrfGuard, RequireCsrf } from '../security/csrf';
import {
  AttachmentIntakeInterceptor,
  attachmentUploadInterceptor,
} from './config/attachment-upload.interceptor';

/**
 * AttachmentsController - Multi-target file uploads
 *
 * Thin HTTP adapter over the attachments CQRS ports. Each route maps its parent
 * param to an `AttachmentContext` `target` and dispatches through
 * `ATTACHMENT_QUERY_TOKEN` / `ATTACHMENT_COMMAND_TOKEN` — the controller no
 * longer knows about TypeORM, the `uploads/` directory, or how files are stored.
 *
 * CSRF Protection: Uploads and deletes require x-csrf-token header.
 * MIME Filtering: Only allowed file types accepted.
 */
@Controller()
@UseGuards(JwtAuthGuard, StatefulCsrfGuard, PermissionsGuard)
export class AttachmentsController {
  constructor(
    @Inject(ATTACHMENT_QUERY_TOKEN)
    private readonly query: IAttachmentQuery,
    @Inject(ATTACHMENT_COMMAND_TOKEN)
    private readonly command: IAttachmentCommand,
    @Inject(FILE_STORAGE_PROVIDER)
    private readonly storage: IStoragePort,
    private readonly content: FileContentService,
  ) {}

  private async upload(
    ctx: AttachmentContext,
    file: Express.Multer.File,
    request: { user: JwtRequestUser },
  ) {
    const req = request as ExpressRequest & { user: JwtRequestUser };
    const abort = new AbortController();
    const cancel = () => {
      if (!req.res?.writableEnded) abort.abort();
    };
    req.once?.('aborted', cancel);
    req.res?.once('close', cancel);
    try {
      const result = await this.command.createForTarget(ctx, {
        buffer: file?.buffer,
        originalName: file?.originalname,
        mimeType: file?.mimetype,
        signal: abort.signal,
      });
      return attachmentResponse(result);
    } finally {
      req.removeListener?.('aborted', cancel);
      req.res?.removeListener('close', cancel);
    }
  }

  // ───────────────────────────── Project ──────────────────────────────
  @RequireCsrf()
  @RequirePermission('attachments:create')
  @Post('projects/:projectId/attachments')
  @UseInterceptors(AttachmentIntakeInterceptor, attachmentUploadInterceptor())
  async uploadProject(
    @Param('projectId') projectId: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() req: { user: JwtRequestUser },
  ) {
    const ctx: AttachmentContext = {
      target: 'project',
      projectId,
      userId: req.user.userId,
    };
    return this.upload(ctx, file, req);
  }

  @RequirePermission('attachments:view')
  @Get('projects/:projectId/attachments')
  async findAllProject(
    @Param('projectId') projectId: string,
    @Request() req: { user: JwtRequestUser },
  ) {
    return (
      await this.query.listForTarget({
        target: 'project',
        projectId,
        userId: req.user.userId,
      })
    ).map(attachmentResponse);
  }

  @RequirePermission('attachments:view')
  @Get('projects/:projectId/attachments/history')
  async getProjectAttachmentHistory(
    @Param('projectId') projectId: string,
    @Request() req: { user: JwtRequestUser },
  ) {
    return (await this.query.getHistory(projectId, req.user.userId)).map(
      attachmentHistoryResponse,
    );
  }

  @RequireCsrf()
  @RequirePermission('attachments:delete')
  @Delete('projects/:projectId/attachments/:attachmentId')
  async removeProject(
    @Param('projectId') projectId: string,
    @Param('attachmentId') attachmentId: string,
    @Request() req: { user: JwtRequestUser },
  ) {
    await this.command.removeForTarget(
      { target: 'project', projectId, userId: req.user.userId },
      attachmentId,
    );
    return { message: 'Attachment deleted' };
  }

  // ────────────────────────────── Issue ───────────────────────────────
  @RequireCsrf()
  @RequirePermission('attachments:create')
  @Post('projects/:projectId/issues/:issueId/attachments')
  @UseInterceptors(AttachmentIntakeInterceptor, attachmentUploadInterceptor())
  async uploadIssue(
    @Param('projectId') projectId: string,
    @Param('issueId') issueId: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() req: { user: JwtRequestUser },
  ) {
    const ctx: AttachmentContext = {
      target: 'issue',
      projectId,
      parentId: issueId,
      userId: req.user.userId,
    };
    return this.upload(ctx, file, req);
  }

  @RequirePermission('attachments:view')
  @Get('projects/:projectId/issues/:issueId/attachments')
  async findAllIssue(
    @Param('projectId') projectId: string,
    @Param('issueId') issueId: string,
    @Request() req: { user: JwtRequestUser },
  ) {
    return (
      await this.query.listForTarget({
        target: 'issue',
        projectId,
        parentId: issueId,
        userId: req.user.userId,
      })
    ).map(attachmentResponse);
  }

  @RequireCsrf()
  @RequirePermission('attachments:delete')
  @Delete('projects/:projectId/issues/:issueId/attachments/:attachmentId')
  async removeIssue(
    @Param('projectId') projectId: string,
    @Param('issueId') issueId: string,
    @Param('attachmentId') attachmentId: string,
    @Request() req: { user: JwtRequestUser },
  ) {
    await this.command.removeForTarget(
      {
        target: 'issue',
        projectId,
        parentId: issueId,
        userId: req.user.userId,
      },
      attachmentId,
    );
    return { message: 'Attachment deleted' };
  }

  // ───────────────────────────── Release ──────────────────────────────
  @RequireCsrf()
  @RequirePermission('attachments:create')
  @Post('projects/:projectId/releases/:releaseId/attachments')
  @UseInterceptors(AttachmentIntakeInterceptor, attachmentUploadInterceptor())
  async uploadRelease(
    @Param('projectId') projectId: string,
    @Param('releaseId') releaseId: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() req: { user: JwtRequestUser },
  ) {
    const ctx: AttachmentContext = {
      target: 'release',
      projectId,
      parentId: releaseId,
      userId: req.user.userId,
    };
    return this.upload(ctx, file, req);
  }

  @RequirePermission('attachments:view')
  @Get('projects/:projectId/releases/:releaseId/attachments')
  async findAllRelease(
    @Param('projectId') projectId: string,
    @Param('releaseId') releaseId: string,
    @Request() req: { user: JwtRequestUser },
  ) {
    return (
      await this.query.listForTarget({
        target: 'release',
        projectId,
        parentId: releaseId,
        userId: req.user.userId,
      })
    ).map(attachmentResponse);
  }

  @RequireCsrf()
  @RequirePermission('attachments:delete')
  @Delete('projects/:projectId/releases/:releaseId/attachments/:attachmentId')
  async removeRelease(
    @Param('projectId') projectId: string,
    @Param('releaseId') releaseId: string,
    @Param('attachmentId') attachmentId: string,
    @Request() req: { user: JwtRequestUser },
  ) {
    await this.command.removeForTarget(
      {
        target: 'release',
        projectId,
        parentId: releaseId,
        userId: req.user.userId,
      },
      attachmentId,
    );
    return { message: 'Attachment deleted' };
  }

  // ────────────────────────────── Sprint ──────────────────────────────
  @RequireCsrf()
  @RequirePermission('attachments:create')
  @Post('projects/:projectId/sprints/:sprintId/attachments')
  @UseInterceptors(AttachmentIntakeInterceptor, attachmentUploadInterceptor())
  async uploadSprint(
    @Param('projectId') projectId: string,
    @Param('sprintId') sprintId: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() req: { user: JwtRequestUser },
  ) {
    const ctx: AttachmentContext = {
      target: 'sprint',
      projectId,
      parentId: sprintId,
      userId: req.user.userId,
    };
    return this.upload(ctx, file, req);
  }

  @RequirePermission('attachments:view')
  @Get('projects/:projectId/sprints/:sprintId/attachments')
  async findAllSprint(
    @Param('projectId') projectId: string,
    @Param('sprintId') sprintId: string,
    @Request() req: { user: JwtRequestUser },
  ) {
    return (
      await this.query.listForTarget({
        target: 'sprint',
        projectId,
        parentId: sprintId,
        userId: req.user.userId,
      })
    ).map(attachmentResponse);
  }

  @RequireCsrf()
  @RequirePermission('attachments:delete')
  @Delete('projects/:projectId/sprints/:sprintId/attachments/:attachmentId')
  async removeSprint(
    @Param('projectId') projectId: string,
    @Param('sprintId') sprintId: string,
    @Param('attachmentId') attachmentId: string,
    @Request() req: { user: JwtRequestUser },
  ) {
    await this.command.removeForTarget(
      {
        target: 'sprint',
        projectId,
        parentId: sprintId,
        userId: req.user.userId,
      },
      attachmentId,
    );
    return { message: 'Attachment deleted' };
  }

  // ───────────────────────────── Comment ──────────────────────────────
  @RequireCsrf()
  @RequirePermission('attachments:create')
  @Post('projects/:projectId/issues/:issueId/comments/:commentId/attachments')
  @UseInterceptors(AttachmentIntakeInterceptor, attachmentUploadInterceptor())
  async uploadComment(
    @Param('projectId') projectId: string,
    @Param('issueId') issueId: string,
    @Param('commentId') commentId: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() req: { user: JwtRequestUser },
  ) {
    const ctx: AttachmentContext = {
      target: 'comment',
      projectId,
      issueId,
      parentId: commentId,
      userId: req.user.userId,
    };
    return this.upload(ctx, file, req);
  }

  @RequirePermission('attachments:view')
  @Get('projects/:projectId/issues/:issueId/comments/:commentId/attachments')
  async findAllComment(
    @Param('projectId') projectId: string,
    @Param('issueId') issueId: string,
    @Param('commentId') commentId: string,
    @Request() req: { user: JwtRequestUser },
  ) {
    return (
      await this.query.listForTarget({
        target: 'comment',
        projectId,
        issueId,
        parentId: commentId,
        userId: req.user.userId,
      })
    ).map(attachmentResponse);
  }

  @RequireCsrf()
  @RequirePermission('attachments:delete')
  @Delete(
    'projects/:projectId/issues/:issueId/comments/:commentId/attachments/:attachmentId',
  )
  async removeComment(
    @Param('projectId') projectId: string,
    @Param('issueId') issueId: string,
    @Param('commentId') commentId: string,
    @Param('attachmentId') attachmentId: string,
    @Request() req: { user: JwtRequestUser },
  ) {
    await this.command.removeForTarget(
      {
        target: 'comment',
        projectId,
        issueId,
        parentId: commentId,
        userId: req.user.userId,
      },
      attachmentId,
    );
    return { message: 'Attachment deleted' };
  }

  // ───────────────────────────── Download ─────────────────────────────
  @RequirePermission('attachments:view')
  @Get('projects/:projectId/attachments/:attachmentId/download')
  async downloadAttachment(
    @Param('projectId') projectId: string,
    @Param('attachmentId') attachmentId: string,
    @Request() req: { user: JwtRequestUser },
    @Res() res: Response,
  ) {
    const ctx: AttachmentContext = {
      target: 'project',
      projectId,
      userId: req.user.userId,
    };
    const abort = new AbortController();
    const cancel = () => {
      if (!res.writableEnded) abort.abort();
    };
    res.once('close', cancel);
    try {
      const attachment = await this.query.findForDownload(ctx, attachmentId);
      this.content.assertAvailable();
      const bytes = await this.storage.read(attachment.filename, abort.signal);
      const accepted = await this.content.accept(bytes, abort.signal);
      const current = await this.query.findForDownload(ctx, attachmentId);
      if (current.filename !== attachment.filename)
        throw new ServiceUnavailableException('File operation cancelled');
      assertNotCancelled(abort.signal);
      res.setHeader('Content-Disposition', 'attachment; filename="attachment"');
      res.setHeader('Content-Type', accepted.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Length', accepted.bytes.length);
      const stream = Readable.from([accepted.bytes]);
      res.once('close', () => stream.destroy());
      stream.once('error', () => res.destroy());
      stream.pipe(res);
    } finally {
      res.removeListener('close', cancel);
    }
  }
}
