import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { OAuthService } from './oauth.service';
import { IntegrationType } from '../entities/integration.entity';

describe('OAuthService', () => {
  let service: OAuthService;

  const mockConfigService = {
    get: jest.fn((key: string): string | null => {
      const config: Record<string, string> = {
        GITHUB_CLIENT_ID: 'github-id',
        GITHUB_CLIENT_SECRET: 'github-secret',
        GITHUB_REDIRECT_URI:
          'http://localhost:3000/api/integrations/oauth/github/callback',
        SLACK_CLIENT_ID: 'slack-id',
        SLACK_CLIENT_SECRET: 'slack-secret',
        SLACK_REDIRECT_URI:
          'http://localhost:3000/api/integrations/oauth/slack/callback',
        FRONTEND_URL: 'http://localhost:3000',
      };
      return config[key] ?? null;
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OAuthService,
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<OAuthService>(OAuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('buildAuthorizeUrl', () => {
    it('should generate correct GitHub URL', () => {
      const url = service.buildAuthorizeUrl(IntegrationType.GITHUB, 'state123');
      expect(url).toContain('https://github.com/login/oauth/authorize');
      expect(url).toContain('client_id=github-id');
      expect(url).toContain('state=state123');
    });

    it('should generate correct Slack URL', () => {
      const url = service.buildAuthorizeUrl(IntegrationType.SLACK, 'state123');
      expect(url).toContain('https://slack.com/oauth/v2/authorize');
      expect(url).toContain('client_id=slack-id');
      expect(url).toContain('state=state123');
    });

    it('should throw error for unsupported provider', () => {
      expect(() =>
        service.buildAuthorizeUrl('INVALID' as IntegrationType, 'state'),
      ).toThrow();
    });
  });

  describe('exchangeCodeForTokens', () => {
    // Mock fetch for token exchange tests
    global.fetch = jest.fn();

    it('should exchange code for token (GitHub)', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: (): Promise<{ access_token: string; token_type: string }> =>
          Promise.resolve({
            access_token: 'gh-token',
            token_type: 'bearer',
          }),
      });

      const result = await service.exchangeCodeForTokens(
        IntegrationType.GITHUB,
        'code123',
      );

      expect(result).toEqual({
        access_token: 'gh-token',
        token_type: 'bearer',
      });
      expect(global.fetch).toHaveBeenCalledWith(
        'https://github.com/login/oauth/access_token',
        expect.any(Object),
      );
    });

    it('should exchange code for token (Slack)', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: (): Promise<{
          ok: boolean;
          authed_user: { access_token: string };
          access_token: string;
        }> =>
          Promise.resolve({
            ok: true,
            authed_user: { access_token: 'slack-token' },
            access_token: 'slack-token',
          }),
      });

      const result = await service.exchangeCodeForTokens(
        IntegrationType.SLACK,
        'code123',
      );

      expect(result).toHaveProperty('access_token');
    });
  });
});

describe('D1 OAuth protocol boundaries', () => {
  let service: OAuthService;
  let config: ConfigService;
  const originalFetch = global.fetch;
  const transport = jest.fn<Promise<Response>, [string, RequestInit]>();
  beforeEach(() => {
    transport.mockReset();
    global.fetch = transport;
    config = new ConfigService({
      NODE_ENV: 'test',
      app: { apiBaseUrl: 'http://127.0.0.1:3000' },
      GITHUB_CLIENT_ID: 'ordinary-id',
      GITHUB_CLIENT_SECRET: 'ordinary-secret',
      GITHUB_APP_CLIENT_ID: 'app-id',
      GITHUB_APP_CLIENT_SECRET: 'app-secret',
      JIRA_CLIENT_ID: 'jira-id',
      JIRA_CLIENT_SECRET: 'jira-secret',
    });
    service = new OAuthService(config);
  });
  afterEach(() => {
    global.fetch = originalFetch;
  });
  const respond = (value: unknown, status = 200) =>
    transport.mockResolvedValueOnce(
      new Response(JSON.stringify(value), { status }),
    );

  it('uses distinct App credentials, configured redirect and S256 verifier', async () => {
    const challenge = 'a'.repeat(43);
    const url = new URL(
      service.buildGitHubAppAuthorizeUrl('opaque-unit-state', challenge),
    );
    expect(url.searchParams.get('client_id')).toBe('app-id');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toBe(challenge);
    respond({ access_token: 'synthetic-provider-token' });
    await service.exchangeGitHubAppCode('synthetic-code', 'b'.repeat(43));
    const options = transport.mock.calls[0][1];
    const fields = new URLSearchParams(options.body as string);
    expect(fields.get('client_id')).toBe('app-id');
    expect(fields.get('code_verifier')).toBe('b'.repeat(43));
    expect(fields.get('redirect_uri')).toBe(
      'http://127.0.0.1:3000/api/integrations/github-app/callback',
    );
    expect(options.redirect).toBe('error');
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it('uses the documented Jira JSON token request rather than form encoding', async () => {
    respond({ access_token: 'synthetic-jira-token' });
    await service.exchangeCodeForTokens(IntegrationType.JIRA, 'synthetic-code');
    const options = transport.mock.calls[0][1];
    expect(new Headers(options.headers).get('Content-Type')).toBe(
      'application/json',
    );
    expect(JSON.parse(options.body as string) as unknown).toMatchObject({
      grant_type: 'authorization_code',
      client_id: 'jira-id',
    });
  });

  it('limits PKCE claims to supported current flows and keeps provider aliases', () => {
    expect(
      Object.values(IntegrationType).filter((type) =>
        service.supportsPkce(type),
      ),
    ).toEqual([IntegrationType.GITHUB, IntegrationType.MICROSOFT_TEAMS]);
    expect(service.resolveType('google')).toBe(
      IntegrationType.GOOGLE_WORKSPACE,
    );
    expect(service.resolveType('microsoft')).toBe(
      IntegrationType.MICROSOFT_TEAMS,
    );
    expect(() => service.resolveType('../other')).toThrow(
      'Unsupported OAuth provider',
    );
  });

  it.each([
    'javascript:alert(1)',
    'https://user:secret@example.invalid/callback',
    'https://example.invalid/#token',
  ])('rejects unsafe configured redirect %s', (uri) => {
    expect(() => service.validateRedirect(uri)).toThrow(
      'redirect configuration unavailable',
    );
    expect(transport).not.toHaveBeenCalled();
  });

  it('requires TLS and actual provider credentials in production', () => {
    config.set('NODE_ENV', 'production');
    expect(() => service.validateRedirect('http://127.0.0.1/callback')).toThrow(
      'redirect configuration unavailable',
    );
    config.set('NODE_ENV', 'test');
    config.set('GITHUB_CLIENT_SECRET', '');
    expect(() =>
      service.buildAuthorizeUrl(IntegrationType.GITHUB, 'opaque-state'),
    ).toThrow('provider configuration unavailable');
    expect(transport).not.toHaveBeenCalled();
  });

  it.each([
    null,
    [],
    {},
    { error: 'private-canary' },
    { ok: false, access_token: 'synthetic' },
    { access_token: '' },
    { access_token: 'bad token' },
    { access_token: 'synthetic', expires_in: -1 },
    { access_token: 'synthetic', refresh_token: {} },
    { access_token: 'synthetic', scope: [] },
  ])('rejects a malformed provider token result', async (value) => {
    respond(value);
    await expect(
      service.exchangeCodeForTokens(IntegrationType.GITHUB, 'synthetic-code'),
    ).rejects.toThrow('Invalid OAuth provider response');
  });

  it('never echoes upstream rejection text or transport exceptions', async () => {
    respond({ error: 'private-upstream-canary' }, 400);
    await expect(
      service.exchangeCodeForTokens(IntegrationType.GITHUB, 'synthetic-code'),
    ).rejects.toThrow('OAuth authorization code rejected');
    transport.mockRejectedValueOnce(
      new DOMException('private-upstream-canary', 'TimeoutError'),
    );
    await expect(
      service.exchangeCodeForTokens(IntegrationType.GITHUB, 'synthetic-code'),
    ).rejects.toThrow('OAuth provider exchange unavailable');
  });
});
