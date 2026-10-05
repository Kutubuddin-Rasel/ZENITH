import {
  Controller,
  Get,
  Delete,
  Param,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { SessionsService } from './sessions.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CsrfGuard, RequireCsrf } from '../security/csrf';

interface AuthRequest {
  user: {
    userId: string;
    sessionId?: string;
    currentTokenHash?: string;
  };
}

/**
 * Sessions Controller
 *
 * Manages user session lifecycle (list, revoke).
 *
 * SECURITY:
 * - All endpoints require JwtAuthGuard
 * - State-changing methods (DELETE) require CSRF protection
 * - Uses StatefulCsrfGuard for Redis-backed token verification
 */
@Controller('users/me/sessions')
@UseGuards(JwtAuthGuard, CsrfGuard)
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) {}

  /**
   * GET /users/me/sessions
   * List all active sessions for the current user
   * Returns device info, location, timestamps (NEVER the token)
   *
   * No CSRF required - read-only operation
   */
  @Get()
  async listSessions(@Request() req: AuthRequest) {
    const current = req.user.sessionId
      ? await this.sessionsService.findById(req.user.sessionId)
      : null;
    const sessions = await this.sessionsService.listUserSessions(
      req.user.userId,
      current?.tokenHash,
    );

    return {
      sessions,
      total: sessions.length,
    };
  }

  /**
   * DELETE /users/me/sessions/:id
   * Revoke a specific session (log out that device)
   *
   * CSRF REQUIRED: State-changing operation
   * Could be exploited to log user out of legitimate devices
   */
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @RequireCsrf()
  async revokeSession(
    @Param('id') sessionId: string,
    @Request() req: AuthRequest,
  ) {
    const success = await this.sessionsService.revokeSession(
      sessionId,
      req.user.userId,
    );

    if (!success) {
      throw new NotFoundException('Session not found');
    }

    return {
      success: true,
      message: 'Session revoked successfully',
    };
  }

  /**
   * DELETE /users/me/sessions
   * Revoke all sessions except current (log out everywhere else)
   *
   * CSRF REQUIRED: High-security state-changing operation
   * Mass session termination is a destructive action
   */
  @Delete()
  @HttpCode(HttpStatus.OK)
  @RequireCsrf()
  async revokeAllSessions(@Request() req: AuthRequest) {
    // If we have the current session ID, preserve it
    const currentSessionId = req.user.sessionId;

    let revokedCount: number;
    if (currentSessionId) {
      revokedCount = await this.sessionsService.revokeAllExceptCurrent(
        req.user.userId,
        currentSessionId,
      );
    } else {
      // No current session info, revoke all
      revokedCount = await this.sessionsService.revokeAllSessions(
        req.user.userId,
      );
    }

    return {
      success: true,
      message: `${revokedCount} session(s) revoked`,
      revokedCount,
    };
  }
}
