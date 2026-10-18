import { safeDiagnostic } from '../../common/logging/safe-diagnostic.util';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Request } from 'express';
import { CookieService } from '../services/cookie.service';
import { AuditService } from '../../audit/services/audit.service';
import {
  AuditEventType,
  AuditSeverity,
} from '../../audit/entities/audit-log.entity';
import { SYSTEM_TENANT_ID } from '../../audit/audit.constants';
import {
  CSRF_RATE_LIMITER_TOKEN,
  CSRF_CONFIG_TOKEN,
  ICsrfRateLimiter,
  ICsrfConfig,
} from '../../security/csrf';
// ============================================================================
// FAILURE REASONS
// ============================================================================

enum CsrfFailureReason {
  HEADER_MISSING = 'header_token_missing',
  COOKIE_MISSING = 'cookie_token_missing',
  TOKEN_MISMATCH = 'token_mismatch',
  IP_BANNED = 'ip_rate_limited',
  ORIGIN_INVALID = 'origin_invalid',
}

// ============================================================================
// STATELESS CSRF GUARD (Double-Submit Cookie Pattern)
// ============================================================================

/**
 * ============================================================================
 * STATELESS CSRF GUARD (Double-Submit Cookie Pattern)
 * ============================================================================
 *
 * USE THIS GUARD FOR:
 * - General cookie-authenticated endpoints
 * - Token refresh operations
 * - Session validation
 *
 * DO NOT USE FOR:
 * - Password changes (use StatefulCsrfGuard)
 * - 2FA operations (use StatefulCsrfGuard)
 * - Account deletion (use StatefulCsrfGuard)
 *
 * RATE LIMITING (Penalty Box):
 * - Tracks CSRF failures per IP in Redis
 * - 10 failures in 5 minutes → 5-minute soft ban
 * - Banned IPs get 429 immediately (before validation)
 *
 * @see StatefulCsrfGuard for high-security operations
 */
@Injectable()
export class StatelessCsrfGuard implements CanActivate {
  private readonly logger = new Logger(StatelessCsrfGuard.name);

  constructor(
    private readonly cookieService: CookieService,
    private readonly auditService: AuditService,
    @Inject(CSRF_RATE_LIMITER_TOKEN)
    private readonly rateLimiter: ICsrfRateLimiter,
    @Inject(CSRF_CONFIG_TOKEN) private readonly csrfConfig: ICsrfConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const clientIp = this.extractClientIp(request);

    // =========================================================================
    // STEP 1: CHECK BAN (Before any validation - save CPU)
    // =========================================================================
    const isBanned = await this.rateLimiter.isBanned(clientIp);
    if (isBanned) {
      this.logger.warn(`CSRF BANNED IP: ${clientIp} - Dropping request`);
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too many CSRF failures. Please wait and try again.',
          error: 'Too Many Requests',
          retryAfter: this.csrfConfig.banDurationSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // =========================================================================
    // STEP 2: CSRF VALIDATION
    // =========================================================================
    const headerToken = this.cookieService.extractCsrfTokenFromHeader(request);
    const cookieToken = this.cookieService.extractCsrfTokenFromCookie(request);

    let failureReason: CsrfFailureReason | null = null;

    if (!this.cookieService.validateCsrfOrigin(request)) {
      failureReason = CsrfFailureReason.ORIGIN_INVALID;
    } else if (!headerToken) {
      failureReason = CsrfFailureReason.HEADER_MISSING;
    } else if (!cookieToken) {
      failureReason = CsrfFailureReason.COOKIE_MISSING;
    } else {
      const isValid = this.cookieService.validateCsrfToken(request);
      if (!isValid) {
        failureReason = CsrfFailureReason.TOKEN_MISMATCH;
      }
    }

    // =========================================================================
    // STEP 3: HANDLE FAILURE (Increment counter, possibly ban)
    // =========================================================================
    if (failureReason) {
      await this.handleFailure(request, clientIp, failureReason);
      throw new ForbiddenException(
        'CSRF token validation failed. Please refresh and try again.',
      );
    }

    return true;
  }

  private async handleFailure(
    request: Request,
    clientIp: string,
    reason: CsrfFailureReason,
  ): Promise<void> {
    await this.logCsrfFailure(request, reason);
    const record = await this.rateLimiter.recordFailure(clientIp);
    if (record.banTriggered) {
      this.logger.warn(
        `CSRF ban activated for ${clientIp} after ${record.failureCount} failures`,
      );
      try {
        await this.auditService.log({
          organizationId: SYSTEM_TENANT_ID,
          eventType: AuditEventType.CSRF_VALIDATION_FAILED,
          severity: AuditSeverity.HIGH,
          description: `CSRF rate limit ban triggered after ${record.failureCount} failures`,
          ipAddress: clientIp,
          resourceType: 'csrf',
          details: {
            failureReason: 'rate_limit_ban_triggered',
            failureCount: record.failureCount,
            banDurationSeconds: this.csrfConfig.banDurationSeconds,
            guardType: 'stateless',
          },
        });
      } catch (error) {
        this.logger.error(
          'Failed to log CSRF ban trigger event',
          safeDiagnostic(error),
        );
      }
    }
  }

  /**
   * Log CSRF validation failure with forensic details.
   */
  private async logCsrfFailure(
    request: Request,
    reason: CsrfFailureReason,
  ): Promise<void> {
    const userId = this.extractUserIdSafely(request);
    const isAuthenticated = userId !== 'anonymous';
    const path = request.path || request.url;
    const method = request.method;
    const ipAddress = this.extractClientIp(request);
    const userAgent = request.headers['user-agent'] || 'unknown';

    try {
      await this.auditService.log({
        organizationId: SYSTEM_TENANT_ID,
        eventType: AuditEventType.CSRF_VALIDATION_FAILED,
        severity: AuditSeverity.HIGH,
        description: `Stateless CSRF validation failed: ${reason}`,
        userId: isAuthenticated ? userId : undefined,
        ipAddress,
        userAgent,
        resourceType: 'csrf',
        details: {
          failureReason: reason,
          guardType: 'stateless',
          path,
          method,
          isAuthenticated,
          hasHeaderToken: !!request.headers['x-csrf-token'],
          hasCookieToken: !!request.cookies?.csrf_token,
        },
      });
    } catch (error) {
      this.logger.error(
        'Failed to log CSRF_VALIDATION_FAILED event',
        safeDiagnostic(error),
      );
    }

    this.logger.warn(
      `CSRF BLOCKED (Stateless): ${reason} | ${method} ${path} | IP: ${ipAddress} | User: ${userId}`,
    );
  }

  private extractUserIdSafely(request: Request): string {
    // Define expected user properties for type safety
    interface RequestWithUser extends Request {
      user?: {
        userId?: string;
        id?: string;
        sub?: string;
      };
    }
    const typedRequest = request as RequestWithUser;
    return (
      typedRequest.user?.userId ||
      typedRequest.user?.id ||
      typedRequest.user?.sub ||
      'anonymous'
    );
  }

  private extractClientIp(request: Request): string {
    return request.ip || request.socket?.remoteAddress || 'unknown';
  }
}

// ============================================================================
// BACKWARD COMPATIBILITY ALIAS
// ============================================================================
/**
 * @deprecated Use StatelessCsrfGuard instead
 */
export { StatelessCsrfGuard as CsrfGuard };
