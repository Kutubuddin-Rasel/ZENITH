import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { JwtService } from '@nestjs/jwt';
import { WsJwtGuard } from './ws-jwt.guard';
import { SKIP_WS_AUTH_KEY } from '../decorators/skip-ws-auth.decorator';

class Handler {
  handle(this: void) {}
}

describe('WsJwtGuard current token contract', () => {
  const secret = 'a2-synthetic-ws-secret';
  const jwt = new JwtService({ secret });
  const guard = new WsJwtGuard(
    new Reflector(),
    jwt,
    new ConfigService({ JWT_SECRET: secret }),
  );
  function context(
    handshake: {
      auth?: Record<string, unknown>;
      query?: Record<string, unknown>;
      headers?: Record<string, string>;
    } = {},
  ) {
    const data: Record<string, unknown> = {};
    const client = {
      handshake: { auth: {}, query: {}, headers: {}, ...handshake },
      data,
    };
    const ctx = new ExecutionContextHost(
      [client],
      Handler,
      Handler.prototype.handle,
    );
    ctx.setType('ws');
    return { ctx, client };
  }
  afterEach(() =>
    Reflect.deleteMetadata(SKIP_WS_AUTH_KEY, Handler.prototype.handle),
  );

  it.each(['auth', 'query', 'header'])('retains %s token source', (source) => {
    const token = jwt.sign({ sub: 'local-user', roles: ['member'] });
    const handshake =
      source === 'auth'
        ? { auth: { token } }
        : source === 'query'
          ? { query: { token } }
          : { headers: { authorization: `Bearer ${token}` } };
    const { ctx, client } = context(handshake);
    expect(guard.canActivate(ctx)).toBe(true);
    expect(client.data.user).toEqual(jwt.verify<object>(token));
  });
  it('denies missing tokens without attaching identity', () => {
    const { ctx, client } = context();
    expect(guard.canActivate(ctx)).toBe(false);
    expect(client.data).toEqual({});
  });
  it.each(['invalid', 'expired'])(
    'denies %s tokens without attaching identity',
    (kind) => {
      const token =
        kind === 'invalid'
          ? 'forged'
          : jwt.sign({ sub: 'local-user' }, { expiresIn: -1 });
      const { ctx, client } = context({ auth: { token } });
      expect(guard.canActivate(ctx)).toBe(false);
      expect(client.data).toEqual({});
    },
  );
  it('retains the existing handler skip decorator', () => {
    Reflect.defineMetadata(SKIP_WS_AUTH_KEY, true, Handler.prototype.handle);
    expect(guard.canActivate(context().ctx)).toBe(true);
  });
  it('retains non-WebSocket pass-through', () => {
    const { ctx } = context();
    ctx.setType('http');
    expect(guard.canActivate(ctx)).toBe(true);
  });
});
