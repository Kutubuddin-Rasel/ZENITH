import { TenantRepository, TenantRepositoryFactory } from '../../core/tenant';
import {
  Injectable,
  Logger,
  ForbiddenException,
  ServiceUnavailableException,
  NotImplementedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { Integration, IntegrationType } from '../entities/integration.entity';
import { WebhookVerificationService } from './webhook-verification.service';
import { TargetAuthorizationService } from '../../core/auth/authorization/target-authorization.service';

/**
 * Response from GitHub's installation token endpoint.
 */
interface InstallationTokenResponse {
  token: string;
  expires_at: string;
  permissions: Record<string, string>;
  repository_selection: string;
}

/**
 * Cached installation token with expiration.
 */
interface CachedToken {
  token: string;
  expiresAt: Date;
}

/**
 * GitHub App Installation event payload.
 */
export interface GitHubInstallationPayload {
  action:
    | 'created'
    | 'deleted'
    | 'suspend'
    | 'unsuspend'
    | 'new_permissions_accepted';
  installation: {
    id: number;
    account: {
      login: string;
      id: number;
      type: 'User' | 'Organization';
    };
    repository_selection: 'all' | 'selected';
    permissions: Record<string, string>;
    events: string[];
  };
  repositories?: Array<{
    id: number;
    name: string;
    full_name: string;
    private: boolean;
  }>;
  sender: {
    login: string;
    id: number;
  };
}

/**
 * GitHub App Installation Repositories event payload.
 */
export interface GitHubInstallationRepositoriesPayload {
  action: 'added' | 'removed';
  installation: {
    id: number;
    account: {
      login: string;
      type: 'User' | 'Organization';
    };
  };
  repository_selection: 'all' | 'selected';
  repositories_added: Array<{
    id: number;
    name: string;
    full_name: string;
    private: boolean;
  }>;
  repositories_removed: Array<{
    id: number;
    name: string;
    full_name: string;
  }>;
  sender: {
    login: string;
  };
}

/**
 * Service for GitHub App authentication and token management.
 *
 * GitHub App authentication flow:
 * 1. Generate a JWT signed with the App's private key (valid 10 min)
 * 2. Use JWT to request an Installation Access Token (valid 1 hour)
 * 3. Use Installation Token for API calls
 *
 * This provides organization-level access that survives employee turnover,
 * unlike OAuth App tokens which are tied to individual users.
 */
@Injectable()
export class GitHubAppService {
  private readonly integrationRepo: TenantRepository<Integration>;
  private readonly logger = new Logger(GitHubAppService.name);
  private readonly githubApiBase = 'https://api.github.com';

  // Cache for installation tokens (key: installationId, value: token + expiry)
  private tokenCache = new Map<string, CachedToken>();
  private readonly verifiedInstallations = new WeakMap<
    GitHubInstallationPayload,
    {
      actorId: string;
      organizationId: string;
      payload: GitHubInstallationPayload;
    }
  >();

  // Token refresh buffer (refresh 5 minutes before expiry)
  private readonly TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;

  constructor(
    private configService: ConfigService,
    @InjectRepository(Integration)
    integrationRepo: Repository<Integration>,
    private readonly tenantRepositoryFactory: TenantRepositoryFactory,
    private readonly verification: WebhookVerificationService,
    private readonly authorization: TargetAuthorizationService,
  ) {
    this.integrationRepo = tenantRepositoryFactory.create(
      integrationRepo,
      'organizationId',
    );
  }

  /**
   * Check if GitHub App is configured with required env vars.
   */
  isConfigured(): boolean {
    const appId = this.configService.get<string>('GITHUB_APP_ID');
    const privateKey = this.configService.get<string>('GITHUB_APP_PRIVATE_KEY');
    return !!(appId && privateKey);
  }

  /**
   * Get the GitHub App ID.
   */
  getAppId(): string {
    const appId = this.configService.get<string>('GITHUB_APP_ID');
    if (!appId) {
      throw new ServiceUnavailableException(
        'GitHub App configuration unavailable',
      );
    }
    return appId;
  }

  /**
   * Get the GitHub App private key (PEM format).
   */
  private getPrivateKey(): string {
    const privateKey = this.configService.get<string>('GITHUB_APP_PRIVATE_KEY');
    if (!privateKey) {
      throw new Error('GITHUB_APP_PRIVATE_KEY is not configured');
    }
    // Handle escaped newlines from env var
    return privateKey.replace(/\\n/g, '\n');
  }

  /**
   * Get the GitHub App webhook secret for signature verification.
   */
  getWebhookSecret(): string | undefined {
    return this.configService.get<string>('GITHUB_APP_WEBHOOK_SECRET');
  }

  /**
   * Generate a JWT for GitHub App authentication.
   *
   * The JWT is signed with the app's private key (RS256 algorithm)
   * and is valid for 10 minutes (GitHub's limit).
   *
   * @returns Signed JWT string
   */
  generateAppJWT(): string {
    const appId = this.getAppId();
    const privateKey = this.getPrivateKey();

    const now = Math.floor(Date.now() / 1000);
    // GitHub allows max 10 minutes, use 5 minutes to be safe with clock drift
    const expiry = now + 300; // 5 minutes

    // JWT Header
    const header = {
      alg: 'RS256',
      typ: 'JWT',
    };

    // JWT Payload - use shorter window to avoid clock drift issues
    const payload = {
      iat: now - 30, // Issued 30 seconds in the past to account for clock drift
      exp: expiry,
      iss: appId, // GitHub App ID
    };

    // Encode header and payload
    const encodedHeader = this.base64UrlEncode(JSON.stringify(header));
    const encodedPayload = this.base64UrlEncode(JSON.stringify(payload));

    // Create signature
    const signatureInput = `${encodedHeader}.${encodedPayload}`;
    const sign = crypto.createSign('RSA-SHA256');
    sign.update(signatureInput);
    sign.end();

    // Use crypto.createPrivateKey to properly parse the key for OpenSSL 3.x compatibility
    // This handles both PKCS#1 (RSA PRIVATE KEY) and PKCS#8 (PRIVATE KEY) formats
    let keyObject: crypto.KeyObject;
    try {
      keyObject = crypto.createPrivateKey({
        key: privateKey,
        format: 'pem',
      });
    } catch (keyError) {
      this.logger.error(
        'Failed to parse private key. Make sure GITHUB_APP_PRIVATE_KEY is a valid PEM-formatted RSA private key.',
      );
      this.logger.error(
        'Key should start with -----BEGIN RSA PRIVATE KEY----- or -----BEGIN PRIVATE KEY-----',
      );
      throw keyError;
    }

    const signature = sign.sign(keyObject);
    const encodedSignature = this.base64UrlEncode(signature);

    return `${encodedHeader}.${encodedPayload}.${encodedSignature}`;
  }

  /**
   * Base64 URL encode for JWT.
   */
  private base64UrlEncode(input: string | Buffer): string {
    const base64 = Buffer.isBuffer(input)
      ? input.toString('base64')
      : Buffer.from(input).toString('base64');

    return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  /**
   * Get an Installation Access Token for a specific installation.
   *
   * This token is used for API calls scoped to the installation.
   * Tokens are cached and automatically refreshed before expiry.
   *
   * @param installationId - GitHub App installation ID
   * @returns Installation access token
   */
  async getInstallationToken(installationId: string): Promise<string> {
    // Check cache first
    const cached = this.tokenCache.get(installationId);
    if (
      cached &&
      cached.expiresAt.getTime() > Date.now() + this.TOKEN_REFRESH_BUFFER_MS
    ) {
      return cached.token;
    }

    this.logger.debug(`Fetching new installation token for ${installationId}`);

    // Generate JWT
    const jwt = this.generateAppJWT();

    // Request installation token
    const response = await fetch(
      `${this.githubApiBase}/app/installations/${installationId}/access_tokens`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${jwt}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      this.logger.error(
        `Failed to get installation token: ${response.status} - ${errorText}`,
      );
      throw new Error(
        `Failed to get GitHub installation token: ${response.status}`,
      );
    }

    const data = (await response.json()) as InstallationTokenResponse;

    // Cache the token
    const expiresAt = new Date(data.expires_at);
    this.tokenCache.set(installationId, {
      token: data.token,
      expiresAt,
    });

    this.logger.debug(
      `Got new installation token for ${installationId}, expires at ${expiresAt.toISOString()}`,
    );

    return data.token;
  }

  /**
   * Execute a function with an installation access token.
   *
   * Handles token caching and automatic refresh.
   * Use this to wrap all GitHub API calls.
   *
   * @param installationId - GitHub App installation ID
   * @param fn - Function to execute with the token
   * @returns Result of the function
   */
  async executeWithInstallationToken<T>(
    installationId: string,
    fn: (token: string) => Promise<T>,
  ): Promise<T> {
    const token = await this.getInstallationToken(installationId);
    return fn(token);
  }

  /**
   * Delete a GitHub App installation.
   *
   * This fully uninstalls the app from the user/organization's GitHub account.
   * Uses the App JWT (not installation token) for authentication.
   *
   * @param installationId - GitHub App installation ID to delete
   */
  async deleteInstallation(installationId: string): Promise<void> {
    const jwt = this.generateAppJWT();

    this.logger.log(`Deleting GitHub App installation ${installationId}`);

    const response = await fetch(
      `https://api.github.com/app/installations/${installationId}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${jwt}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      },
    );

    if (!response.ok && response.status !== 404) {
      const errorText = await response.text();
      this.logger.error(
        `Failed to delete installation ${installationId}: ${response.status} - ${errorText}`,
      );
      throw new Error(
        `Failed to delete GitHub installation: ${response.status}`,
      );
    }

    // Clear token cache for this installation
    this.tokenCache.delete(installationId);

    this.logger.log(
      `GitHub App installation ${installationId} deleted successfully`,
    );
  }

  /**
   * Verify GitHub webhook signature.
   *
   * @param payload - Raw request body
   * @param signature - x-hub-signature-256 header value
   * @returns true if signature is valid
   */
  verifyWebhookSignature(payload: Buffer, signature: string): boolean {
    const secret = this.getWebhookSecret();
    if (!secret) {
      this.logger.warn('GitHub App webhook secret not configured');
      return false;
    }

    return this.verification.verifyGitHubSignature(payload, signature, secret);
  }

  private async userRequest(token: string, path: string): Promise<unknown> {
    try {
      const response = await fetch(`${this.githubApiBase}${path}`, {
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      });
      if ([401, 403, 404].includes(response.status))
        throw new ForbiddenException('GitHub installation is not authorized');
      if (!response.ok) throw new Error('Provider unavailable');
      return (await response.json()) as unknown;
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      throw new ServiceUnavailableException(
        'GitHub installation verification unavailable',
      );
    }
  }

  async verifyUserInstallation(
    token: string,
    installationId: string,
  ): Promise<GitHubInstallationPayload> {
    const actor = await this.requireCreator();
    if (
      !/^[1-9]\d{0,15}$/.test(installationId) ||
      !Number.isSafeInteger(Number(installationId))
    )
      throw new ForbiddenException('Invalid GitHub installation');
    const appId = Number(this.getAppId());
    if (!Number.isSafeInteger(appId) || appId <= 0)
      throw new ServiceUnavailableException(
        'GitHub App configuration unavailable',
      );
    let found: Record<string, unknown> | undefined;
    for (let page = 1; page <= 10; page++) {
      const value = await this.userRequest(
        token,
        `/user/installations?per_page=100&page=${page}`,
      );
      if (
        !value ||
        typeof value !== 'object' ||
        !Array.isArray((value as Record<string, unknown>).installations)
      )
        throw new ServiceUnavailableException(
          'GitHub installation verification unavailable',
        );
      const installations = (value as { installations: unknown[] })
        .installations;
      for (const item of installations) {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          const row = item as Record<string, unknown>;
          if (row.id === Number(installationId) && row.app_id === appId)
            found = row;
        }
      }
      if (found || installations.length < 100) break;
    }
    if (!found || found.suspended_at !== null)
      throw new ForbiddenException('GitHub installation is not authorized');
    const account = found.account;
    const permissions = found.permissions;
    if (
      !account ||
      typeof account !== 'object' ||
      Array.isArray(account) ||
      !permissions ||
      typeof permissions !== 'object' ||
      Array.isArray(permissions) ||
      !Array.isArray(found.events) ||
      !found.events.every((event) => typeof event === 'string') ||
      !['all', 'selected'].includes(String(found.repository_selection))
    )
      throw new ServiceUnavailableException(
        'GitHub installation verification unavailable',
      );
    const owner = account as Record<string, unknown>;
    if (
      typeof owner.login !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(owner.login) ||
      typeof owner.id !== 'number' ||
      !Number.isSafeInteger(owner.id) ||
      owner.id <= 0 ||
      !['User', 'Organization'].includes(String(owner.type)) ||
      !Object.values(permissions).every((value) =>
        ['read', 'write', 'admin'].includes(String(value)),
      )
    )
      throw new ServiceUnavailableException(
        'GitHub installation verification unavailable',
      );
    const repos: NonNullable<GitHubInstallationPayload['repositories']> = [];
    for (let page = 1; page <= 10; page++) {
      const value = await this.userRequest(
        token,
        `/user/installations/${installationId}/repositories?per_page=100&page=${page}`,
      );
      if (
        !value ||
        typeof value !== 'object' ||
        !Array.isArray((value as Record<string, unknown>).repositories)
      )
        throw new ServiceUnavailableException(
          'GitHub repository verification unavailable',
        );
      const rows = (value as { repositories: unknown[] }).repositories;
      for (const item of rows) {
        if (!item || typeof item !== 'object' || Array.isArray(item))
          throw new ServiceUnavailableException(
            'GitHub repository verification unavailable',
          );
        const repo = item as Record<string, unknown>;
        if (
          typeof repo.id !== 'number' ||
          !Number.isSafeInteger(repo.id) ||
          repo.id <= 0 ||
          typeof repo.name !== 'string' ||
          typeof repo.full_name !== 'string' ||
          !repo.full_name
            .toLowerCase()
            .startsWith(owner.login.toLowerCase() + '/') ||
          typeof repo.private !== 'boolean'
        )
          throw new ServiceUnavailableException(
            'GitHub repository verification unavailable',
          );
        repos.push({
          id: repo.id,
          name: repo.name,
          full_name: repo.full_name,
          private: repo.private,
        });
      }
      if (rows.length < 100) break;
      if (page === 10)
        throw new ServiceUnavailableException(
          'GitHub repository selection exceeds supported verification limit',
        );
    }
    const profile = await this.userRequest(token, '/user');
    if (!profile || typeof profile !== 'object' || Array.isArray(profile))
      throw new ServiceUnavailableException(
        'GitHub user verification unavailable',
      );
    const user = profile as Record<string, unknown>;
    if (
      typeof user.id !== 'number' ||
      !Number.isSafeInteger(user.id) ||
      user.id <= 0 ||
      typeof user.login !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(user.login)
    )
      throw new ServiceUnavailableException(
        'GitHub user verification unavailable',
      );
    const current = await this.requireCreator();
    if (
      current.id !== actor.id ||
      current.organizationId !== actor.organizationId
    )
      throw new ForbiddenException('GitHub installation actor changed');
    const payload: GitHubInstallationPayload = {
      action: 'created',
      installation: {
        id: Number(installationId),
        account: {
          id: owner.id,
          login: owner.login,
          type: owner.type as 'User' | 'Organization',
        },
        permissions: permissions as Record<string, string>,
        events: found.events,
        repository_selection: found.repository_selection as 'all' | 'selected',
      },
      repositories: repos,
      sender: { id: user.id, login: user.login },
    };
    this.verifiedInstallations.set(payload, {
      actorId: actor.id,
      organizationId: actor.organizationId,
      payload: structuredClone(payload),
    });
    return payload;
  }

  /**
   * Handle GitHub App installation event.
   *
   * Refreshes one existing tenant mapping from an actual verified continuation.
   */
  async handleInstallationEvent(
    payload: GitHubInstallationPayload,
    organizationId: string,
  ): Promise<Integration | null> {
    const actor = await this.requireCreator();
    const verified = this.verifiedInstallations.get(payload);
    this.verifiedInstallations.delete(payload);
    if (
      !verified ||
      verified.actorId !== actor.id ||
      verified.organizationId !== actor.organizationId ||
      organizationId !== actor.organizationId ||
      payload.action !== 'created'
    )
      throw new ForbiddenException(
        'Verified installation continuation is required',
      );
    const installation = verified.payload.installation;
    return this.integrationRepo.transaction(async (repository) => {
      const integration = await repository.findOne({
        where: {
          organizationId,
          type: IntegrationType.GITHUB,
          installationId: String(installation.id),
        },
        lock: { mode: 'pessimistic_write' },
      });
      // shortcut: new installation ownership needs approved global authority before provisioning.
      if (
        !integration ||
        !integration.isActive ||
        integration.isLegacyOAuth ||
        integration.accountLogin !== installation.account.login ||
        integration.accountType !== installation.account.type
      )
        throw new ForbiddenException(
          'Current GitHub installation mapping is required',
        );
      await this.requireCreator();
      integration.config = {
        ...integration.config,
        repositories: verified.payload.repositories!.map((r) => r.full_name),
      };
      // The active mapping stays locked; write only verified metadata, never stale activation or credentials.
      await repository.save({ id: integration.id, config: integration.config });
      return integration;
    });
  }

  async handleInstallationRepositoriesEvent(
    _payload: GitHubInstallationRepositoriesPayload,
  ): Promise<never> {
    await this.requireCreator();
    throw new NotImplementedException(
      'GITHUB_CALLBACK_UNAVAILABLE: Approved event authority and durable acceptance are required',
    );
  }

  private async requireCreator() {
    const actor = await this.authorization.currentActor();
    if (!actor.isSuperAdmin)
      throw new ForbiddenException(
        'Current integration creation authority is required',
      );
    return actor;
  }

  /**
   * List all accessible repositories for an installation.
   */
  async listInstallationRepositories(
    installationId: string,
  ): Promise<Array<{ full_name: string; name: string; private: boolean }>> {
    return this.executeWithInstallationToken(installationId, async (token) => {
      const repos: Array<{
        full_name: string;
        name: string;
        private: boolean;
      }> = [];
      let page = 1;
      const perPage = 100;

      while (true) {
        const response = await fetch(
          `${this.githubApiBase}/installation/repositories?per_page=${perPage}&page=${page}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'application/vnd.github+json',
              'X-GitHub-Api-Version': '2022-11-28',
            },
          },
        );

        if (!response.ok) {
          throw new Error(`Failed to list repositories: ${response.status}`);
        }

        const data = (await response.json()) as {
          repositories?: Array<{
            full_name: string;
            name: string;
            private: boolean;
          }>;
        };
        const pageRepos = data.repositories ?? [];

        repos.push(
          ...pageRepos.map((r) => ({
            full_name: r.full_name,
            name: r.name,
            private: r.private,
          })),
        );

        if (pageRepos.length < perPage) {
          break;
        }

        page++;
        if (page > 10) {
          this.logger.warn('Reached pagination limit');
          break;
        }
      }

      return repos;
    });
  }

  /**
   * Get GitHub App installation URL for user to install the app.
   */
  getInstallationUrl(state?: string): string {
    const appSlug =
      this.configService.get<string>('GITHUB_APP_SLUG') || 'zenith-pm';
    const baseUrl = `https://github.com/apps/${appSlug}/installations/new`;

    if (state) {
      return `${baseUrl}?state=${encodeURIComponent(state)}`;
    }

    return baseUrl;
  }
}
