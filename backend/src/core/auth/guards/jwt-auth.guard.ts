import {
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import {
  SESSION_QUERY_TOKEN,
  ISessionQuery,
  SessionStatus,
} from '../../../session';
import { AccessTokenClaims } from '../../../auth';
import { API_KEY_ROUTE } from '../../../common/decorators/api-key-route.decorator';
import {
  TENANT_CONTEXT_WRITER_TOKEN,
  type ITenantContextWriter,
} from '../../tenant';

/** Registered bearer access strategy; optional enterprise session IDs are bound to it. */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    private readonly reflector: Reflector,
    @Inject(SESSION_QUERY_TOKEN) private readonly sessions: ISessionQuery,
    @Inject(TENANT_CONTEXT_WRITER_TOKEN)
    private readonly tenant: ITenantContextWriter,
  ) {
    super();
  }

  async canActivate(context: ExecutionContext) {
    if (context.getType() !== 'http') return true;
    if (this.reflector.get<boolean>(API_KEY_ROUTE, context.getHandler()))
      return true;
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const authenticated = await super.canActivate(context);
    if (!authenticated) return false;
    const req = context.switchToHttp().getRequest<{
      user: AccessTokenClaims;
      sessionID?: string;
      sessionId?: string;
      headers: Record<string, string | string[] | undefined>;
      cookies?: { sessionId?: unknown };
      query?: { sessionId?: unknown };
    }>();
    // Credential validation supplies the current persisted owner before session lookup.
    if (req.user.organizationId) {
      this.tenant.setTenantId(req.user.organizationId);
      this.tenant.setActorId?.(req.user.userId);
      const revoke = this.tenant.scopeRevoker?.();
      if (revoke) {
        const response = context
          .switchToHttp()
          .getResponse<{ once(event: string, handler: () => void): void }>();
        response.once('finish', revoke);
        response.once('close', revoke);
      }
    }
    const id =
      req.headers['x-session-id'] ??
      req.cookies?.sessionId ??
      req.query?.sessionId;
    if (id !== undefined) {
      if (
        !req.user.organizationId ||
        typeof id !== 'string' ||
        !id ||
        id.length > 512
      )
        throw new UnauthorizedException('Invalid session');
      const session = await this.sessions.getSession(id);
      if (
        !session ||
        session.userId !== req.user.userId ||
        session.status !== SessionStatus.ACTIVE ||
        session.isLocked ||
        session.expiresAt.getTime() <= Date.now() ||
        (session.user?.organizationId ?? undefined) !==
          req.user.organizationId ||
        session.user?.passwordVersion !== req.user.passwordVersion
      ) {
        throw new UnauthorizedException('Invalid session');
      }
      req.sessionID = id;
      req.sessionId = id;
    }
    return true;
  }
}
