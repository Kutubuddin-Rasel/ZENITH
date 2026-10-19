import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  ServiceUnavailableException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import {
  FileContentService,
  FILE_CONTENT_UNAVAILABLE,
  ATTACHMENT_MAX_FILE_SIZE,
} from '../services/file-content.service';
export { ATTACHMENT_MAX_FILE_SIZE } from '../services/file-content.service';

@Injectable()
export class AttachmentIntakeInterceptor implements NestInterceptor {
  constructor(private readonly content: FileContentService) {}
  intercept(context: ExecutionContext, next: CallHandler) {
    if (
      context.switchToHttp().getRequest<{ params: { releaseId?: string } }>()
        .params.releaseId
    )
      throw new ServiceUnavailableException(FILE_CONTENT_UNAVAILABLE);
    this.content.assertAvailable();
    return next.handle();
  }
}

export const attachmentUploadInterceptor = () =>
  FileInterceptor('file', {
    storage: memoryStorage(),
    limits: {
      fileSize: ATTACHMENT_MAX_FILE_SIZE,
      files: 1,
      fields: 0,
      parts: 2, // Busboy also counts the terminating boundary; files/fields enforce one file only.
      fieldNameSize: 100,
      fieldSize: 1024,
      headerPairs: 20,
    },
  });
