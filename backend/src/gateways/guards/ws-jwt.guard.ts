import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthenticatedSocket } from '../interfaces/gateways.interfaces';
import { SKIP_WS_AUTH_KEY } from '../decorators/skip-ws-auth.decorator';
import { WsAuthenticator } from '../services/ws-authenticator.service';

@Injectable()
export class WsJwtGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: WsAuthenticator,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'ws') return true;
    if (
      this.reflector.getAllAndOverride<boolean>(SKIP_WS_AUTH_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const client = context.switchToWs().getClient<AuthenticatedSocket>();
    try {
      const user = await this.auth.verify(this.auth.extractToken(client) || '');
      if (!client.data.user || client.data.user.id !== user.id)
        throw new Error('Identity changed');
      client.data.user = user;
      return true;
    } catch {
      client.disconnect(true);
      return false;
    }
  }
}
