import {
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { validate as isUuid } from 'uuid';
import {
  TOKEN_VERIFIER_TOKEN,
  type AccessTokenClaims,
  type ITokenVerifier,
} from '../../auth';
import { SECURITY_STORE_TOKEN } from '../../cache/constants/cache.tokens';
import type { ISecurityStore } from '../../cache/interfaces/cache.interfaces';
import { TargetAuthorizationService } from '../../core/auth/authorization/target-authorization.service';
import { IntegrationType } from '../entities/integration.entity';

export const CALLBACK_COOKIE = 'zenith_callback';
export const CALLBACK_COOKIE_PATH = '/api/integrations';
const OPTIONS = { namespace: 'inbound_callback' } as const;
const TTL_MS = 600_000;

export interface CallbackBinding {
  readonly operation:
    | 'oauth-connect'
    | 'github-install'
    | 'github-install-authorize';
  readonly provider: IntegrationType;
  readonly callbackUri: string;
  readonly returnUri: string;
  readonly pkce: boolean;
}

export interface CallbackRecord extends CallbackBinding {
  readonly identity: AccessTokenClaims;
  readonly browserProofHash: string;
  readonly issuedAt: number;
  readonly expiresAt: number;
  readonly verifier?: string;
  readonly installationId?: string;
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function isRecord(value: unknown): value is CallbackRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const r = value as Record<string, unknown>;
  const identity = r.identity;
  if (!identity || typeof identity !== 'object' || Array.isArray(identity))
    return false;
  const i = identity as Record<string, unknown>;
  return (
    ['oauth-connect', 'github-install', 'github-install-authorize'].includes(
      String(r.operation),
    ) &&
    Object.values(IntegrationType).includes(r.provider as IntegrationType) &&
    typeof r.callbackUri === 'string' &&
    typeof r.returnUri === 'string' &&
    typeof r.pkce === 'boolean' &&
    typeof r.browserProofHash === 'string' &&
    /^[a-f0-9]{64}$/.test(r.browserProofHash) &&
    typeof r.issuedAt === 'number' &&
    Number.isSafeInteger(r.issuedAt) &&
    typeof r.expiresAt === 'number' &&
    Number.isSafeInteger(r.expiresAt) &&
    r.expiresAt > r.issuedAt &&
    r.expiresAt - r.issuedAt <= TTL_MS &&
    typeof i.userId === 'string' &&
    isUuid(i.userId) &&
    typeof i.organizationId === 'string' &&
    isUuid(i.organizationId) &&
    typeof i.exp === 'number' &&
    r.expiresAt <= i.exp * 1000 &&
    (!r.pkce ||
      (typeof r.verifier === 'string' &&
        /^[A-Za-z0-9_-]{43}$/.test(r.verifier))) &&
    (r.operation !== 'github-install-authorize' ||
      (typeof r.installationId === 'string' &&
        /^[1-9]\d{0,15}$/.test(r.installationId)))
  );
}

@Injectable()
export class CallbackStateService {
  // Only an actual consumed object may advance; Redis remains the shared replay authority.
  private readonly consumed = new WeakSet<CallbackRecord>();

  constructor(
    @Inject(SECURITY_STORE_TOKEN) private readonly store: ISecurityStore,
    @Inject(TOKEN_VERIFIER_TOKEN) private readonly credentials: ITokenVerifier,
    private readonly authorization: TargetAuthorizationService,
  ) {}

  async issue(accessToken: string, binding: CallbackBinding) {
    const identity = await this.credentials.verifyAccess(accessToken);
    await this.requireCreator(identity);
    const now = Date.now();
    return this.write({
      ...binding,
      identity: Object.freeze({ ...identity }),
      browserProofHash: '',
      issuedAt: now,
      expiresAt: Math.min(now + TTL_MS, identity.exp * 1000),
    });
  }

  private async requireCreator(identity: AccessTokenClaims): Promise<void> {
    const actor = await this.authorization.currentActor(identity.userId);
    if (!actor.isSuperAdmin || actor.organizationId !== identity.organizationId)
      throw new ForbiddenException(
        'Current integration creation authority is required',
      );
  }

  private async write(record: CallbackRecord, existingProof?: string) {
    const state = randomBytes(32).toString('hex');
    const browserProof = existingProof ?? randomBytes(32).toString('hex');
    const verifier = record.pkce
      ? randomBytes(32).toString('base64url')
      : undefined;
    const stored = Object.freeze({
      ...record,
      browserProofHash: hash(browserProof),
      verifier,
    });
    const ttl = Math.floor((stored.expiresAt - Date.now()) / 1000);
    if (ttl <= 0)
      throw new UnauthorizedException('Callback authorization expired');
    const written = await this.store.set(`state:${hash(state)}`, stored, {
      ...OPTIONS,
      ttl,
    });
    if (!written)
      throw new ServiceUnavailableException('Callback state unavailable');
    return {
      state,
      browserProof,
      expiresAt: stored.expiresAt,
      challenge: verifier
        ? createHash('sha256').update(verifier).digest('base64url')
        : undefined,
    };
  }

  async consume(
    state: unknown,
    browserProof: unknown,
    binding: CallbackBinding,
  ): Promise<CallbackRecord> {
    if (
      typeof state !== 'string' ||
      !/^[a-f0-9]{64}$/.test(state) ||
      typeof browserProof !== 'string' ||
      !/^[a-f0-9]{64}$/.test(browserProof)
    )
      throw new UnauthorizedException('Invalid callback state');
    const key = `state:${hash(state)}`;
    // This preview can reject a mismatch but cannot authorize a callback.
    this.check(
      await this.store.get<unknown>(key, OPTIONS),
      browserProof,
      binding,
    );
    const value = await this.store.consume<unknown>(key, OPTIONS);
    const record = this.check(value, browserProof, binding);
    this.consumed.add(record);
    return record;
  }

  private check(
    value: unknown,
    proof: string,
    binding: CallbackBinding,
  ): CallbackRecord {
    if (value === null)
      throw new UnauthorizedException('Invalid or consumed callback state');
    if (!isRecord(value))
      throw new ServiceUnavailableException('Callback state unavailable');
    if (value.issuedAt > Date.now() || value.expiresAt <= Date.now())
      throw new UnauthorizedException('Callback authorization expired');
    if (
      value.operation !== binding.operation ||
      value.provider !== binding.provider ||
      value.callbackUri !== binding.callbackUri ||
      value.returnUri !== binding.returnUri ||
      value.pkce !== binding.pkce ||
      !timingSafeEqual(
        Buffer.from(value.browserProofHash, 'hex'),
        Buffer.from(hash(proof), 'hex'),
      )
    )
      throw new UnauthorizedException('Invalid callback binding');
    return value;
  }

  async continueInstallation(
    record: CallbackRecord,
    proof: string,
    binding: CallbackBinding,
    installationId: string,
  ) {
    if (
      !this.consumed.delete(record) ||
      record.operation !== 'github-install' ||
      binding.operation !== 'github-install-authorize' ||
      binding.provider !== IntegrationType.GITHUB ||
      binding.callbackUri !== record.callbackUri ||
      binding.returnUri !== record.returnUri ||
      !/^[1-9]\d{0,15}$/.test(installationId) ||
      !timingSafeEqual(
        Buffer.from(record.browserProofHash, 'hex'),
        Buffer.from(hash(proof), 'hex'),
      )
    )
      throw new UnauthorizedException('Invalid installation continuation');
    const current = await this.credentials.validateAccessClaims(
      record.identity,
    );
    await this.requireCreator(current);
    return this.write(
      {
        ...record,
        ...binding,
        identity: Object.freeze({ ...current }),
        installationId,
      },
      proof,
    );
  }
}
