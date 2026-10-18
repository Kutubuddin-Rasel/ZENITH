import { safeStoredOutput } from '../serialization/public-view';
import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  StreamableFile,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Response } from 'express';
import { ApiResponse } from '../interfaces/api-response.interface';

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<
  T,
  ApiResponse<T> | StreamableFile
> {
  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<ApiResponse<T> | StreamableFile> {
    return next.handle().pipe(
      map((data: unknown) => {
        if (data instanceof StreamableFile) return data;
        const response = context.switchToHttp().getResponse<Response>();
        const req = context.switchToHttp().getRequest<{
          method?: string;
          route?: { path?: string };
          url?: string;
        }>();
        const path = req.route?.path || req.url?.split('?')[0] || '';
        const issuance =
          (req.method === 'GET' && path === '/auth/refresh') ||
          (req.method === 'POST' &&
            (/^\/auth\/(?:login|refresh|register|verify-2fa-login|redeem-invite)$/.test(
              path,
            ) ||
              /^\/auth\/2fa\/(?:generate|regenerate-backup-codes)$/.test(
                path,
              ) ||
              /^\/api-keys(?:\/:id\/rotate)?$/.test(path) ||
              /^\/(?:organizations\/:id\/invites|invites(?:\/bulk)?)$/.test(
                path,
              )));
        return {
          success: true,
          statusCode: response.statusCode,
          message: 'Operation successful',
          data: (safeStoredOutput(data, issuance) as T) || null,
          timestamp: new Date().toISOString(),
        };
      }),
    );
  }
}
