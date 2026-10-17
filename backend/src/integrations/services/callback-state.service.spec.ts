import { Test } from '@nestjs/testing';
import {
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID, createHash } from 'crypto';
import { TOKEN_VERIFIER_TOKEN, type AccessTokenClaims } from '../../auth';
import { SECURITY_STORE_TOKEN } from '../../cache/constants/cache.tokens';
import type {
  CacheOptions,
  ISecurityStore,
} from '../../cache/interfaces/cache.interfaces';
import { TargetAuthorizationService } from '../../core/auth/authorization/target-authorization.service';
import { IntegrationType } from '../entities/integration.entity';
import {
  CallbackStateService,
  type CallbackBinding,
  type CallbackRecord,
} from './callback-state.service';

describe('D1 callback operation receipts (unit; real Redis concurrency is separate)', () => {
  let service: CallbackStateService;
  const identity: AccessTokenClaims = {
    userId: randomUUID(),
    organizationId: randomUUID(),
    email: 'synthetic@example.invalid',
    name: 'Synthetic',
    isSuperAdmin: true,
    purpose: 'access',
    passwordVersion: 3,
    sessionId: randomUUID(),
    jti: randomUUID(),
    iat: Math.floor(Date.now() / 1000) - 1,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };
  const binding: CallbackBinding = {
    provider: IntegrationType.GITHUB,
    operation: 'oauth-connect',
    pkce: true,
    callbackUri: 'http://localhost:3000/api/integrations/oauth/github/callback',
    returnUri: 'http://localhost:3001/integrations',
  };
  const store = {
    get: jest.fn(),
    consume: jest.fn(),
    set: jest.fn<Promise<boolean>, [string, unknown, CacheOptions]>(),
    del: jest.fn(),
    incr: jest.fn(),
  } satisfies jest.Mocked<ISecurityStore>;
  const credentials = {
    verifyAccess: jest.fn(),
    validateAccessClaims: jest.fn(),
  };
  const authorization = { currentActor: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    credentials.verifyAccess.mockResolvedValue(identity);
    credentials.validateAccessClaims.mockResolvedValue(identity);
    authorization.currentActor.mockResolvedValue({
      id: identity.userId,
      organizationId: identity.organizationId,
      isSuperAdmin: true,
    });
    store.set.mockResolvedValue(true);
    const module = await Test.createTestingModule({
      providers: [
        CallbackStateService,
        { provide: TOKEN_VERIFIER_TOKEN, useValue: credentials },
        { provide: TargetAuthorizationService, useValue: authorization },
        { provide: SECURITY_STORE_TOKEN, useValue: store },
      ],
    }).compile();
    service = module.get(CallbackStateService);
  });

  const stored = () => store.set.mock.calls.at(-1)![1] as CallbackRecord;
  async function issued(custom = binding) {
    const result = await service.issue('unit-only-credential', custom);
    store.get.mockResolvedValue(stored());
    store.consume.mockResolvedValue(stored());
    return result;
  }

  it('issues unique opaque state with current signed credential, proof hash, expiry and S256 binding', async () => {
    const first = await issued();
    const record = stored();
    const second = await issued();
    expect(credentials.verifyAccess).toHaveBeenCalledWith(
      'unit-only-credential',
    );
    expect(first.state).toMatch(/^[a-f0-9]{64}$/);
    expect(first.state).not.toBe(second.state);
    expect(record.browserProofHash).toBe(
      createHash('sha256').update(first.browserProof).digest('hex'),
    );
    expect(record.expiresAt - record.issuedAt).toBeLessThanOrEqual(600_000);
    expect(first.challenge).toBe(
      createHash('sha256').update(record.verifier!).digest('base64url'),
    );
    expect(JSON.stringify(record)).not.toContain('unit-only-credential');
    expect(store.set.mock.calls[0][2]).toMatchObject({
      namespace: 'inbound_callback',
    });
    expect(typeof store.set.mock.calls[0][2].ttl).toBe('number');
  });

  it('requires current creator authority, regardless of the token label', async () => {
    authorization.currentActor.mockResolvedValue({
      id: identity.userId,
      organizationId: identity.organizationId,
      isSuperAdmin: false,
    });
    await expect(service.issue('credential', binding)).rejects.toThrow(
      ForbiddenException,
    );
    expect(store.set).not.toHaveBeenCalled();
  });

  it('cannot issue from missing trusted actor context', async () => {
    authorization.currentActor.mockRejectedValue(
      new ForbiddenException('Current actor required'),
    );
    await expect(service.issue('credential', binding)).rejects.toThrow(
      ForbiddenException,
    );
    expect(store.set).not.toHaveBeenCalled();
  });

  it('requires an acknowledged state write', async () => {
    store.set.mockResolvedValue(false);
    await expect(service.issue('credential', binding)).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('caps state by the original B2 credential expiry', async () => {
    const short = { ...identity, exp: Math.floor(Date.now() / 1000) + 30 };
    credentials.verifyAccess.mockResolvedValue(short);
    await issued();
    expect(stored().expiresAt).toBe(short.exp * 1000);
  });

  it('only returns an atomically consumed value, then refuses an absent replay', async () => {
    const flow = await issued();
    expect(
      await service.consume(flow.state, flow.browserProof, binding),
    ).toEqual(stored());
    expect(store.consume).toHaveBeenCalledTimes(1);
    expect(store.del).not.toHaveBeenCalled();
    store.get.mockResolvedValue(null);
    await expect(
      service.consume(flow.state, flow.browserProof, binding),
    ).rejects.toThrow('consumed callback state');
    expect(store.consume).toHaveBeenCalledTimes(1);
  });

  it.each([
    'provider',
    'callbackUri',
    'returnUri',
    'operation',
    'pkce',
  ] as const)(
    'rejects changed %s before consuming a valid operation',
    async (field) => {
      const flow = await issued();
      const changed: CallbackBinding =
        field === 'provider'
          ? { ...binding, provider: IntegrationType.SLACK }
          : field === 'operation'
            ? { ...binding, operation: 'github-install' }
            : field === 'pkce'
              ? { ...binding, pkce: false }
              : { ...binding, [field]: 'https://example.invalid/changed' };
      await expect(
        service.consume(flow.state, flow.browserProof, changed),
      ).rejects.toThrow('callback binding');
      expect(store.consume).not.toHaveBeenCalled();
    },
  );

  it('rejects another browser without burning the legitimate state', async () => {
    const flow = await issued();
    await expect(
      service.consume(flow.state, 'a'.repeat(64), binding),
    ).rejects.toThrow('callback binding');
    expect(store.consume).not.toHaveBeenCalled();
  });

  it('rejects expiration and does not consume the stale receipt', async () => {
    const flow = await issued();
    store.get.mockResolvedValue({
      ...stored(),
      issuedAt: Date.now() - 60_000,
      expiresAt: Date.now() - 1,
    });
    await expect(
      service.consume(flow.state, flow.browserProof, binding),
    ).rejects.toThrow('expired');
    expect(store.consume).not.toHaveBeenCalled();
  });

  it('rechecks the returned consumed binding rather than authorizing the preview', async () => {
    const flow = await issued();
    store.consume.mockResolvedValue({
      ...stored(),
      provider: IntegrationType.SLACK,
    });
    await expect(
      service.consume(flow.state, flow.browserProof, binding),
    ).rejects.toThrow('callback binding');
  });

  it.each([{}, [], false, { identity: {} }])(
    'refuses corrupt stored receipts',
    async (value) => {
      const flow = await issued();
      store.get.mockResolvedValue(value);
      await expect(
        service.consume(flow.state, flow.browserProof, binding),
      ).rejects.toThrow('state unavailable');
      expect(store.consume).not.toHaveBeenCalled();
    },
  );

  it('propagates security-store outage without allowing a callback', async () => {
    const flow = await issued();
    store.consume.mockRejectedValue(
      new ServiceUnavailableException('Security state unavailable'),
    );
    await expect(
      service.consume(flow.state, flow.browserProof, binding),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('only advances an actual one-use installation receipt and keeps its original deadline', async () => {
    const initial: CallbackBinding = {
      ...binding,
      operation: 'github-install',
      pkce: false,
    };
    const next: CallbackBinding = {
      ...initial,
      operation: 'github-install-authorize',
      pkce: true,
    };
    const flow = await issued(initial);
    const record = await service.consume(
      flow.state,
      flow.browserProof,
      initial,
    );
    await expect(
      service.continueInstallation(
        { ...record },
        flow.browserProof,
        next,
        '901',
      ),
    ).rejects.toThrow('continuation');
    const advanced = await service.continueInstallation(
      record,
      flow.browserProof,
      next,
      '901',
    );
    expect(stored().expiresAt).toBe(record.expiresAt);
    expect(stored().installationId).toBe('901');
    expect(advanced.challenge).toHaveLength(43);
    await expect(
      service.continueInstallation(record, flow.browserProof, next, '901'),
    ).rejects.toThrow('continuation');
  });
});
