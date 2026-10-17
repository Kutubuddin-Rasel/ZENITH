import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotImplementedException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { createHash } from 'crypto';
import { validate as isUuid } from 'uuid';
import { ConfigService } from '@nestjs/config';
import { TOKEN_VERIFIER_TOKEN, type ITokenVerifier } from '../../auth';
import { SECURITY_STORE_TOKEN } from '../../cache/constants/cache.tokens';
import type { ISecurityStore } from '../../cache/interfaces/cache.interfaces';
import {
  TENANT_CONTEXT_WRITER_TOKEN,
  type ITenantContextWriter,
} from '../../core/tenant';
import { TargetAuthorizationService } from '../../core/auth/authorization/target-authorization.service';
import { IntegrationType } from '../entities/integration.entity';
import { IntegrationService } from './integration.service';
import { OAuthService } from './oauth.service';
import { GitHubAppService } from './github-app.service';
import {
  CallbackStateService,
  type CallbackBinding,
  type CallbackRecord,
} from './callback-state.service';

@Injectable()
export class InboundCallbackService {
  constructor(
    private readonly state: CallbackStateService,
    private readonly oauth: OAuthService,
    private readonly github: GitHubAppService,
    private readonly integrations: IntegrationService,
    private readonly config: ConfigService,
    private readonly cls: ClsService,
    private readonly authorization: TargetAuthorizationService,
    @Inject(TOKEN_VERIFIER_TOKEN) private readonly credentials: ITokenVerifier,
    @Inject(TENANT_CONTEXT_WRITER_TOKEN)
    private readonly tenant: ITenantContextWriter,
    @Inject(SECURITY_STORE_TOKEN) private readonly security: ISecurityStore,
  ) {}

  private destination(path: 'integrations' | 'projects'): string {
    const base = this.oauth.validateRedirect(
      this.config.get<string>('FRONTEND_URL') || 'http://localhost:3001',
    );
    const url = new URL(base);
    if (url.search)
      throw new ServiceUnavailableException(
        'Callback redirect configuration unavailable',
      );
    return `${base.replace(/\/$/, '')}/${path}`;
  }

  private oauthBinding(type: IntegrationType): CallbackBinding {
    return {
      operation: 'oauth-connect',
      provider: type,
      callbackUri: this.oauth.validateRedirect(
        this.oauth.getOAuthConfig(type).redirectUri,
      ),
      returnUri: this.destination('integrations'),
      pkce: this.oauth.supportsPkce(type),
    };
  }

  private installationBinding(authorize = false): CallbackBinding {
    return {
      operation: authorize ? 'github-install-authorize' : 'github-install',
      provider: IntegrationType.GITHUB,
      callbackUri: this.oauth.getGitHubAppOAuthConfig().redirectUri,
      returnUri: this.destination('projects'),
      pkce: authorize,
    };
  }

  async initiateOAuth(type: IntegrationType, token: string) {
    const issued = await this.state.issue(token, this.oauthBinding(type));
    return {
      ...issued,
      authorizeUrl: this.oauth.buildAuthorizeUrl(
        type,
        issued.state,
        issued.challenge,
      ),
    };
  }

  async initiateInstallation(token: string) {
    if (!this.github.isConfigured())
      throw new ServiceUnavailableException(
        'GitHub App configuration unavailable',
      );
    const issued = await this.state.issue(token, this.installationBinding());
    return {
      ...issued,
      installUrl: this.github.getInstallationUrl(issued.state),
      appId: this.github.getAppId(),
    };
  }

  private async current(
    record: CallbackRecord,
    signal?: AbortSignal,
  ): Promise<void> {
    if (signal?.aborted || record.expiresAt <= Date.now())
      throw new UnauthorizedException(
        'Callback authorization expired or cancelled',
      );
    const identity = await this.credentials.validateAccessClaims(
      record.identity,
    );
    const actor = await this.authorization.currentActor(identity.userId);
    if (
      !actor.isSuperAdmin ||
      actor.organizationId !== record.identity.organizationId
    )
      throw new ForbiddenException(
        'Current integration creation authority is required',
      );
  }

  private inScope<T>(
    record: CallbackRecord,
    work: () => Promise<T>,
    signal?: AbortSignal,
    suppliedToken?: string,
  ): Promise<T> {
    return this.cls.runWith({}, async () => {
      // A one-use server receipt supplies this identity; callback payloads never do.
      const identity = await this.credentials.validateAccessClaims(
        record.identity,
      );
      if (!identity.organizationId)
        throw new UnauthorizedException('Callback identity is unavailable');
      this.tenant.setTenantId(identity.organizationId);
      this.tenant.setActorId?.(identity.userId);
      const revoke = this.tenant.scopeRevoker?.();
      if (revoke) signal?.addEventListener('abort', revoke, { once: true });
      try {
        if (suppliedToken) {
          const caller = await this.credentials.verifyAccess(suppliedToken);
          if (
            caller.userId !== identity.userId ||
            caller.organizationId !== identity.organizationId
          )
            throw new UnauthorizedException('Callback actor mismatch');
        }
        await this.current(record, signal);
        return await work();
      } finally {
        if (revoke) signal?.removeEventListener('abort', revoke);
        this.tenant.closeScope?.();
      }
    });
  }

  async completeOAuth(
    type: IntegrationType,
    state: unknown,
    proof: unknown,
    code: unknown,
    error?: unknown,
    signal?: AbortSignal,
    suppliedToken?: string,
  ): Promise<string> {
    if (
      typeof state !== 'string' ||
      (!error && (typeof code !== 'string' || !code))
    )
      throw new BadRequestException('Missing code or state parameter');
    const record = await this.state.consume(
      state,
      proof,
      this.oauthBinding(type),
    );
    return this.inScope(
      record,
      async () => {
        if (error) {
          const denied = new URL(record.returnUri);
          denied.searchParams.set('error', 'oauth_denied');
          return denied.href;
        }
        const tokens = await this.oauth.exchangeCodeForTokens(
          type,
          code as string,
          record.verifier,
        );
        await this.current(record, signal);
        const integration = await this.integrations.createIntegration({
          name: `${type} Integration`,
          type,
          organizationId: record.identity.organizationId!,
          config: {
            syncSettings: { enabled: true, frequency: 'daily', batchSize: 100 },
            notifications: { enabled: true, channels: [], events: [] },
          },
          authConfig: {
            type: 'oauth',
            accessToken: tokens.access_token,
            refreshToken: tokens.refresh_token,
            expiresAt: new Date(
              Date.now() + (tokens.expires_in ?? 3600) * 1000,
            ),
            scopes: tokens.scope?.split(' ') || [],
          },
        });
        const redirect = new URL(record.returnUri);
        redirect.searchParams.set('success', 'true');
        redirect.searchParams.set('id', integration.id);
        redirect.searchParams.set('type', type);
        return redirect.href;
      },
      signal,
      suppliedToken,
    );
  }

  async completeInstallation(
    state: unknown,
    proof: unknown,
    installationId: unknown,
    code: unknown,
    setupAction: unknown,
    signal?: AbortSignal,
    suppliedToken?: string,
  ) {
    if (typeof state !== 'string')
      throw new BadRequestException('Installation state is required');
    if (
      setupAction !== undefined &&
      (typeof setupAction !== 'string' ||
        !['install', 'update'].includes(setupAction))
    )
      throw new BadRequestException('Unsupported installation operation');
    if (code !== undefined && (typeof code !== 'string' || !code))
      throw new BadRequestException('Invalid installation callback');
    const authorize = typeof code === 'string';
    const record = await this.state.consume(
      state,
      proof,
      this.installationBinding(authorize),
    );
    return this.inScope(
      record,
      async () => {
        if (!authorize) {
          if (
            typeof installationId !== 'string' ||
            !/^[1-9]\d{0,15}$/.test(installationId) ||
            !Number.isSafeInteger(Number(installationId))
          )
            throw new BadRequestException('Invalid GitHub installation');
          const existing =
            await this.integrations.findByInstallationId(installationId);
          if (
            !existing ||
            !existing.isActive ||
            existing.isLegacyOAuth ||
            existing.type !== IntegrationType.GITHUB ||
            !existing.accountLogin
          )
            throw new ForbiddenException(
              'Current GitHub installation mapping is required',
            );
          const next = await this.state.continueInstallation(
            record,
            proof as string,
            this.installationBinding(true),
            installationId,
          );
          if (!next.challenge)
            throw new ServiceUnavailableException(
              'Installation state unavailable',
            );
          return {
            redirect: this.oauth.buildGitHubAppAuthorizeUrl(
              next.state,
              next.challenge,
            ),
            continued: true,
          };
        }
        if (
          installationId !== undefined &&
          installationId !== record.installationId
        )
          throw new UnauthorizedException('Installation binding mismatch');
        const selected = record.installationId!;
        const tokens = await this.oauth.exchangeGitHubAppCode(
          code,
          record.verifier!,
        );
        const payload = await this.github.verifyUserInstallation(
          tokens.access_token,
          selected,
        );
        await this.current(record, signal);
        const existing = await this.integrations.findByInstallationId(selected);
        if (
          !existing ||
          !existing.isActive ||
          existing.isLegacyOAuth ||
          existing.type !== IntegrationType.GITHUB ||
          !existing.accountLogin
        )
          throw new ForbiddenException(
            'Current GitHub installation mapping is required',
          );
        await this.current(record, signal);
        const integration = await this.github.handleInstallationEvent(
          payload,
          record.identity.organizationId!,
        );
        if (!integration)
          throw new ServiceUnavailableException(
            'GitHub installation persistence unavailable',
          );
        const redirect = new URL(record.returnUri);
        redirect.searchParams.set('github_connected', 'true');
        redirect.searchParams.set('installation', selected);
        return { redirect: redirect.href, continued: false };
      },
      signal,
      suppliedToken,
    );
  }

  async handleGitHubWebhook(
    raw: unknown,
    signature: unknown,
    event: unknown,
    delivery: unknown,
  ) {
    if (!Buffer.isBuffer(raw) || !raw.length || raw.length > 1_048_576)
      throw new BadRequestException('Original webhook bytes are required');
    if (!this.github.getWebhookSecret())
      throw new ServiceUnavailableException(
        'GitHub webhook configuration unavailable',
      );
    if (
      typeof signature !== 'string' ||
      !this.github.verifyWebhookSignature(raw, signature)
    )
      throw new UnauthorizedException('Invalid GitHub webhook signature');
    if (
      typeof delivery !== 'string' ||
      !isUuid(delivery) ||
      typeof event !== 'string' ||
      ![
        'ping',
        'installation',
        'installation_repositories',
        'push',
        'pull_request',
        'issues',
      ].includes(event)
    )
      throw new BadRequestException('Invalid GitHub event source');
    let value: unknown;
    try {
      value = JSON.parse(raw.toString('utf8')) as unknown;
    } catch {
      throw new BadRequestException('Invalid GitHub event payload');
    }
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new BadRequestException('Invalid GitHub event payload');
    const payload = value as Record<string, unknown>;
    if (event !== 'ping') {
      // A shared provider signature grants no individual/global tenant principal.
      throw new NotImplementedException(
        'GITHUB_CALLBACK_UNAVAILABLE: Approved event authority and durable acceptance are required',
      );
    }
    const hook = payload.hook;
    if (
      !hook ||
      typeof hook !== 'object' ||
      Array.isArray(hook) ||
      (hook as Record<string, unknown>).app_id !==
        Number(this.github.getAppId())
    )
      throw new BadRequestException('GitHub webhook source mismatch');
    // Delivery headers are unsigned; digest replay also cannot become a fresh ping.
    const digest = createHash('sha256').update(raw).digest('hex');
    const seen = await this.security.incr(`github-ping:${digest}`, {
      namespace: 'inbound_callback',
      ttl: 86400,
    });
    return {
      received: true,
      processed: false,
      event: 'ping',
      duplicate: seen > 1,
      reason: 'authenticated_ping',
    };
  }
}
