import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { JwtService } from '@nestjs/jwt';
import { WsJwtGuard } from './ws-jwt.guard';
import { WsAuthenticator } from '../services/ws-authenticator.service';
import { AccessTokenClaims, ITokenVerifier } from '../../auth';
import { SKIP_WS_AUTH_KEY } from '../decorators/skip-ws-auth.decorator';

class Handler {
  handle(this: void) {}
}

describe('WsJwtGuard current token contract', () => {
  const secret = 'a2-synthetic-ws-secret';
  const jwt = new JwtService({ secret });
  const verifier: ITokenVerifier = {
    verifyAccess: (token) => jwt.verifyAsync<AccessTokenClaims>(token),
    verifyRefresh: () => {
      throw new Error('Unused');
    },
    verifyTwoFactorSession: () => {
      throw new Error('Unused');
    },
    validateAccessClaims: () => {
      throw new Error('Unused');
    },
  };
  const guard = new WsJwtGuard(new Reflector(), new WsAuthenticator(verifier));
  function context(
    handshake: {
      auth?: Record<string, unknown>;
      query?: Record<string, unknown>;
      headers?: Record<string, string>;
    } = {},
  ) {
    const data: Record<string, unknown> = { user: { id: 'local-user' } };
    const client = {
      handshake: { auth: {}, query: {}, headers: {}, ...handshake },
      data,
      disconnect: jest.fn(),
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

  it.each(['auth', 'query', 'header'])(
    'retains %s token source',
    async (source) => {
      const token = jwt.sign({ userId: 'local-user', roles: ['member'] });
      const handshake =
        source === 'auth'
          ? { auth: { token } }
          : source === 'query'
            ? { query: { token } }
            : { headers: { authorization: `Bearer ${token}` } };
      const { ctx, client } = context(handshake);
      // The obsolete, unmounted guard accepted queries; the active Board
      // handshake never did. The mounted guard now uses that same extractor.
      expect(await guard.canActivate(ctx)).toBe(source !== 'query');
      if (source !== 'query')
        expect(client.data.user).toMatchObject({ id: 'local-user' });
      else expect(client.disconnect).toHaveBeenCalledWith(true);
    },
  );
  it('denies missing tokens without attaching identity', async () => {
    const { ctx, client } = context();
    expect(await guard.canActivate(ctx)).toBe(false);
    expect(client.data).toEqual({ user: { id: 'local-user' } });
  });
  it.each(['invalid', 'expired'])(
    'denies %s tokens without attaching identity',
    async (kind) => {
      const token =
        kind === 'invalid'
          ? 'forged'
          : jwt.sign({ userId: 'local-user' }, { expiresIn: -1 });
      const { ctx, client } = context({ auth: { token } });
      expect(await guard.canActivate(ctx)).toBe(false);
      expect(client.data).toEqual({ user: { id: 'local-user' } });
    },
  );
  it('retains the existing handler skip decorator', async () => {
    Reflect.defineMetadata(SKIP_WS_AUTH_KEY, true, Handler.prototype.handle);
    expect(await guard.canActivate(context().ctx)).toBe(true);
  });
  it('retains non-WebSocket pass-through', async () => {
    const { ctx } = context();
    ctx.setType('http');
    expect(await guard.canActivate(ctx)).toBe(true);
  });
});
