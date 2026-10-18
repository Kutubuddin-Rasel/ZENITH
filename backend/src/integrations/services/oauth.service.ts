import { safeDiagnostic } from '../../common/logging/safe-diagnostic.util';
import {
  Injectable,
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IntegrationType } from '../entities/integration.entity';
import { AppConfig } from '../../config/app.config';

export interface OAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  authorizeUrl: string;
  tokenUrl: string;
  scopes: string[];
}

export interface OAuthTokens {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
}

/**
 * Service for managing OAuth 2.0 flows for third-party integrations.
 *
 * Enterprise Features:
 * - Redirect URIs are dynamically constructed from API_BASE_URL
 * - Explicit overrides available via *_REDIRECT_URI env vars
 * - Single source of truth for all OAuth configuration
 * - Proper error handling with actionable messages
 */
@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name);
  private readonly apiBaseUrl: string;

  constructor(private configService: ConfigService) {
    // Get API base URL from typed configuration
    const appConfig = this.configService.get<AppConfig>('app');
    this.apiBaseUrl = appConfig?.apiBaseUrl || 'http://localhost:3000';
  }

  /**
   * Builds the default redirect URI for an integration type.
   * Uses API_BASE_URL from configuration.
   */
  private buildDefaultRedirectUri(integrationType: string): string {
    return `${this.apiBaseUrl}/api/integrations/oauth/${integrationType.toLowerCase()}/callback`;
  }

  /**
   * Gets the redirect URI for an integration.
   * Priority: Explicit env var > Dynamic from API_BASE_URL
   */
  private getRedirectUri(type: IntegrationType): string {
    const envVarMap: Record<IntegrationType, string> = {
      [IntegrationType.GITHUB]: 'GITHUB_REDIRECT_URI',
      [IntegrationType.SLACK]: 'SLACK_REDIRECT_URI',
      [IntegrationType.JIRA]: 'JIRA_REDIRECT_URI',
      [IntegrationType.GOOGLE_WORKSPACE]: 'GOOGLE_REDIRECT_URI',
      [IntegrationType.MICROSOFT_TEAMS]: 'MICROSOFT_REDIRECT_URI',
      [IntegrationType.TRELLO]: 'TRELLO_REDIRECT_URI',
    };

    const envVar = envVarMap[type];
    const explicitUri = envVar
      ? this.configService.get<string>(envVar)
      : undefined;

    if (explicitUri) {
      return explicitUri;
    }

    // Build from API_BASE_URL
    const typeNameMap: Record<IntegrationType, string> = {
      [IntegrationType.GITHUB]: 'github',
      [IntegrationType.SLACK]: 'slack',
      [IntegrationType.JIRA]: 'jira',
      [IntegrationType.GOOGLE_WORKSPACE]: 'google',
      [IntegrationType.MICROSOFT_TEAMS]: 'microsoft',
      [IntegrationType.TRELLO]: 'trello',
    };

    return this.buildDefaultRedirectUri(typeNameMap[type] || type);
  }

  /**
   * Gets OAuth configuration for a given integration type.
   * Configuration is loaded from environment variables with dynamic redirect URIs.
   */
  getOAuthConfig(type: IntegrationType): OAuthConfig {
    switch (type) {
      case IntegrationType.GITHUB:
        return {
          clientId: this.getRequiredEnv('GITHUB_CLIENT_ID'),
          clientSecret: this.getRequiredEnv('GITHUB_CLIENT_SECRET'),
          redirectUri: this.getRedirectUri(IntegrationType.GITHUB),
          authorizeUrl: 'https://github.com/login/oauth/authorize',
          tokenUrl: 'https://github.com/login/oauth/access_token',
          scopes: ['repo', 'read:user', 'user:email'],
        };

      case IntegrationType.SLACK:
        return {
          clientId: this.getRequiredEnv('SLACK_CLIENT_ID'),
          clientSecret: this.getRequiredEnv('SLACK_CLIENT_SECRET'),
          redirectUri: this.getRedirectUri(IntegrationType.SLACK),
          authorizeUrl: 'https://slack.com/oauth/v2/authorize',
          tokenUrl: 'https://slack.com/api/oauth.v2.access',
          scopes: [
            'channels:history',
            'channels:read',
            'chat:write',
            'commands',
            'users:read',
          ],
        };

      case IntegrationType.JIRA:
        return {
          clientId: this.getRequiredEnv('JIRA_CLIENT_ID'),
          clientSecret: this.getRequiredEnv('JIRA_CLIENT_SECRET'),
          redirectUri: this.getRedirectUri(IntegrationType.JIRA),
          authorizeUrl: 'https://auth.atlassian.com/authorize',
          tokenUrl: 'https://auth.atlassian.com/oauth/token',
          scopes: [
            'read:jira-work',
            'write:jira-work',
            'read:jira-user',
            'offline_access',
          ],
        };

      case IntegrationType.GOOGLE_WORKSPACE:
        return {
          clientId: this.getRequiredEnv('GOOGLE_CLIENT_ID'),
          clientSecret: this.getRequiredEnv('GOOGLE_CLIENT_SECRET'),
          redirectUri: this.getRedirectUri(IntegrationType.GOOGLE_WORKSPACE),
          authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
          tokenUrl: 'https://oauth2.googleapis.com/token',
          scopes: [
            'https://www.googleapis.com/auth/calendar',
            'https://www.googleapis.com/auth/drive.readonly',
            'https://www.googleapis.com/auth/gmail.send',
          ],
        };

      case IntegrationType.MICROSOFT_TEAMS:
        return {
          clientId: this.getRequiredEnv('MICROSOFT_CLIENT_ID'),
          clientSecret: this.getRequiredEnv('MICROSOFT_CLIENT_SECRET'),
          redirectUri: this.getRedirectUri(IntegrationType.MICROSOFT_TEAMS),
          authorizeUrl:
            'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
          tokenUrl:
            'https://login.microsoftonline.com/common/oauth2/v2.0/token',
          scopes: [
            'https://graph.microsoft.com/Channel.ReadBasic.All',
            'https://graph.microsoft.com/Chat.Read',
            'https://graph.microsoft.com/OnlineMeetings.ReadWrite',
          ],
        };

      case IntegrationType.TRELLO:
        // Trello uses API key + token authentication, not OAuth 2.0
        throw new BadRequestException(
          `Trello uses API key authentication, not OAuth. ` +
            `Please connect using your Trello API key and token. ` +
            `See: https://trello.com/power-ups/admin for API credentials.`,
        );

      default:
        throw new BadRequestException(
          `OAuth not supported for integration type: ${String(type)}`,
        );
    }
  }

  /**
   * Builds the authorization URL for OAuth flow.
   * User should be redirected to this URL to grant permissions.
   */
  resolveType(value: unknown): IntegrationType {
    const aliases: Record<string, IntegrationType> = {
      google: IntegrationType.GOOGLE_WORKSPACE,
      microsoft: IntegrationType.MICROSOFT_TEAMS,
    };
    if (typeof value !== 'string')
      throw new BadRequestException('Unsupported OAuth provider');
    const name = value.toLowerCase();
    const type = aliases[name] ?? name;
    if (!Object.values(IntegrationType).includes(type))
      throw new BadRequestException('Unsupported OAuth provider');
    return type;
  }

  supportsPkce(type: IntegrationType): boolean {
    return [IntegrationType.GITHUB, IntegrationType.MICROSOFT_TEAMS].includes(
      type,
    );
  }

  validateRedirect(uri: string): string {
    let url: URL;
    try {
      url = new URL(uri);
    } catch {
      throw new ServiceUnavailableException(
        'OAuth redirect configuration unavailable',
      );
    }
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.hash ||
      (this.configService.get<string>('NODE_ENV') === 'production' &&
        url.protocol !== 'https:')
    )
      throw new ServiceUnavailableException(
        'OAuth redirect configuration unavailable',
      );
    return url.href;
  }

  private requireConfig(config: OAuthConfig): OAuthConfig {
    if (!config.clientId || !config.clientSecret)
      throw new ServiceUnavailableException(
        'OAuth provider configuration unavailable',
      );
    return {
      ...config,
      redirectUri: this.validateRedirect(config.redirectUri),
    };
  }

  getGitHubAppOAuthConfig(): OAuthConfig {
    return this.requireConfig({
      clientId: this.configService.get<string>('GITHUB_APP_CLIENT_ID') || '',
      clientSecret:
        this.configService.get<string>('GITHUB_APP_CLIENT_SECRET') || '',
      redirectUri:
        this.configService.get<string>('GITHUB_APP_REDIRECT_URI') ||
        `${this.apiBaseUrl.replace(/\/$/, '')}/api/integrations/github-app/callback`,
      authorizeUrl: 'https://github.com/login/oauth/authorize',
      tokenUrl: 'https://github.com/login/oauth/access_token',
      scopes: [],
    });
  }

  buildAuthorizeUrl(
    type: IntegrationType,
    state: string,
    challenge?: string,
  ): string {
    return this.authorizationUrl(
      this.requireConfig(this.getOAuthConfig(type)),
      state,
      challenge,
      type,
    );
  }

  buildGitHubAppAuthorizeUrl(state: string, challenge: string): string {
    return this.authorizationUrl(
      this.getGitHubAppOAuthConfig(),
      state,
      challenge,
      IntegrationType.GITHUB,
    );
  }

  private authorizationUrl(
    config: OAuthConfig,
    state: string,
    challenge: string | undefined,
    type: IntegrationType,
  ): string {
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      scope: config.scopes.join(' '),
      state,
      response_type: 'code',
    });
    if (challenge) {
      if (!/^[A-Za-z0-9_-]{43}$/.test(challenge))
        throw new BadRequestException('Invalid PKCE challenge');
      params.set('code_challenge', challenge);
      params.set('code_challenge_method', 'S256');
    }
    if (type === IntegrationType.GOOGLE_WORKSPACE) {
      params.set('access_type', 'offline');
      params.set('prompt', 'consent');
    }
    if (type === IntegrationType.JIRA) {
      params.set('audience', 'api.atlassian.com');
      params.set('prompt', 'consent');
    }
    return `${config.authorizeUrl}?${params.toString()}`;
  }

  async exchangeCodeForTokens(
    type: IntegrationType,
    code: string,
    verifier?: string,
  ): Promise<OAuthTokens> {
    return this.exchange(
      this.requireConfig(this.getOAuthConfig(type)),
      type,
      code,
      verifier,
    );
  }

  async exchangeGitHubAppCode(
    code: string,
    verifier: string,
  ): Promise<OAuthTokens> {
    return this.exchange(
      this.getGitHubAppOAuthConfig(),
      IntegrationType.GITHUB,
      code,
      verifier,
    );
  }

  private async exchange(
    config: OAuthConfig,
    type: IntegrationType,
    code: string,
    verifier?: string,
  ): Promise<OAuthTokens> {
    if (
      typeof code !== 'string' ||
      !code ||
      code.length > 4096 ||
      (verifier !== undefined && !/^[A-Za-z0-9_-]{43}$/.test(verifier))
    )
      throw new BadRequestException('Invalid OAuth callback');
    const fields: Record<string, string> = {
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.redirectUri,
      grant_type: 'authorization_code',
    };
    if (verifier) fields.code_verifier = verifier;
    try {
      const response = await fetch(config.tokenUrl, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
        headers: {
          'Content-Type':
            type === IntegrationType.JIRA
              ? 'application/json'
              : 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body:
          type === IntegrationType.JIRA
            ? JSON.stringify(fields)
            : new URLSearchParams(fields).toString(),
      });
      if (!response.ok)
        throw new BadRequestException('OAuth authorization code rejected');
      const value: unknown = await response.json();
      if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new BadRequestException('Invalid OAuth provider response');
      const token = value as Record<string, unknown>;
      if (
        token.error ||
        token.ok === false ||
        typeof token.access_token !== 'string' ||
        !token.access_token ||
        token.access_token.length > 16384 ||
        /\s/.test(token.access_token) ||
        (token.refresh_token !== undefined &&
          (typeof token.refresh_token !== 'string' ||
            !token.refresh_token ||
            /\s/.test(token.refresh_token))) ||
        (token.expires_in !== undefined &&
          (typeof token.expires_in !== 'number' ||
            !Number.isSafeInteger(token.expires_in) ||
            token.expires_in <= 0)) ||
        (token.scope !== undefined && typeof token.scope !== 'string') ||
        (token.token_type !== undefined && typeof token.token_type !== 'string')
      )
        throw new BadRequestException('Invalid OAuth provider response');
      return value as OAuthTokens;
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new ServiceUnavailableException(
        'OAuth provider exchange unavailable',
      );
    }
  }

  /**
   * Refreshes an access token using a refresh token.
   * Used when access token expires.
   */
  async refreshAccessToken(
    type: IntegrationType,
    refreshToken: string,
  ): Promise<OAuthTokens> {
    const config = this.getOAuthConfig(type);

    try {
      const response = await fetch(config.tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: new URLSearchParams({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token',
        }).toString(),
      });

      if (!response.ok) {
        this.logger.error(
          `Token refresh failed for ${type}: ${response.status} - [provider details suppressed]`,
        );
        throw new BadRequestException(
          `Failed to refresh access token: ${response.status}`,
        );
      }

      const tokens = (await response.json()) as OAuthTokens;

      this.logger.log(`Successfully refreshed access token: ${type}`);

      return tokens;
    } catch (error) {
      this.logger.error(
        `Error refreshing access token (${type}):`,
        safeDiagnostic(error),
      );
      throw new BadRequestException('OAuth token refresh unavailable');
    }
  }

  /**
   * Gets required environment variable or throws error.
   * Returns empty string during initialization to allow lazy validation.
   */
  private getRequiredEnv(key: string): string {
    const value = this.configService.get<string>(key);

    if (!value) {
      // Log warning but don't throw during configuration loading
      // The actual error will be thrown when OAuth flow is initiated
      this.logger.warn(
        `Missing OAuth configuration: ${key}. ` +
          `OAuth flow for this integration will fail until configured.`,
      );
      return '';
    }

    return value;
  }

  /**
   * Validates OAuth state parameter to prevent CSRF attacks.
   */
  validateState(receivedState: string, expectedState: string): boolean {
    return receivedState === expectedState;
  }
}
