import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { TenantRepositoryFactory } from '../../core/tenant';
import { TargetAuthorizationService } from '../../core/auth/authorization/target-authorization.service';
import { Integration, IntegrationType } from '../entities/integration.entity';
import { GitHubAppService } from './github-app.service';
import { WebhookVerificationService } from './webhook-verification.service';

describe('D1 GitHub App user proof and existing mapping', () => {
  let service: GitHubAppService;
  const originalFetch = global.fetch;
  const fetchMock = jest.fn<Promise<Response>, [string, RequestInit]>();
  const actor = {
    id: randomUUID(),
    organizationId: randomUUID(),
    isSuperAdmin: true,
  };
  const authorization = { currentActor: jest.fn() };
  const repo = { findOne: jest.fn(), save: jest.fn(), transaction: jest.fn() };
  const installation = () => ({
    id: 901,
    app_id: 431,
    suspended_at: null,
    account: { id: 1901, login: 'd1-a', type: 'Organization' },
    repository_selection: 'selected',
    permissions: { contents: 'read' },
    events: ['push'],
  });
  const json = (value: unknown, status = 200) =>
    new Response(JSON.stringify(value), { status });
  const proof = () => {
    fetchMock.mockResolvedValueOnce(json({ installations: [installation()] }));
    fetchMock.mockResolvedValueOnce(
      json({
        repositories: [
          { id: 2901, name: 'repo', full_name: 'd1-a/repo', private: true },
        ],
      }),
    );
    fetchMock.mockResolvedValueOnce(json({ id: 3901, login: 'actual-user' }));
    return service.verifyUserInstallation('synthetic-unit-user-token', '901');
  };
  beforeEach(async () => {
    jest.resetAllMocks();
    global.fetch = fetchMock;
    authorization.currentActor.mockResolvedValue(actor);
    repo.transaction.mockImplementation(
      (work: (value: typeof repo) => Promise<unknown>) => work(repo),
    );
    const module = await Test.createTestingModule({
      providers: [
        GitHubAppService,
        WebhookVerificationService,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => (key === 'GITHUB_APP_ID' ? '431' : undefined),
          },
        },
        { provide: getRepositoryToken(Integration), useValue: {} },
        { provide: TenantRepositoryFactory, useValue: { create: () => repo } },
        { provide: TargetAuthorizationService, useValue: authorization },
      ],
    }).compile();
    service = module.get(GitHubAppService);
  });
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('uses only fixed user-token endpoints and carries actual provider user identity', async () => {
    const payload = await proof();
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
      'https://api.github.com/user/installations?per_page=100&page=1',
      'https://api.github.com/user/installations/901/repositories?per_page=100&page=1',
      'https://api.github.com/user',
    ]);
    expect(
      fetchMock.mock.calls.every((call) => call[1].redirect === 'error'),
    ).toBe(true);
    expect(payload.sender).toEqual({ id: 3901, login: 'actual-user' });
    expect(payload.repositories?.map((r) => r.full_name)).toEqual([
      'd1-a/repo',
    ]);
  });

  it.each(['wrong-id', 'wrong-app', 'suspended', 'missing-suspension'])(
    'rejects %s without deriving an installation from the supplied number',
    async (kind) => {
      const row = installation();
      const data: Record<string, unknown> = { ...row };
      if (kind === 'wrong-id') data.id = 902;
      if (kind === 'wrong-app') data.app_id = 432;
      if (kind === 'suspended') data.suspended_at = new Date().toISOString();
      if (kind === 'missing-suspension') delete data.suspended_at;
      fetchMock.mockResolvedValueOnce(json({ installations: [data] }));
      await expect(
        service.verifyUserInstallation('synthetic-token', '901'),
      ).rejects.toThrow('not authorized');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(repo.save).not.toHaveBeenCalled();
    },
  );

  it.each(['bad-account', 'bad-permission', 'bad-repository', 'bad-profile'])(
    'rejects malformed %s rather than linking placeholder metadata',
    async (kind) => {
      const row: Record<string, unknown> = { ...installation() };
      if (kind === 'bad-account')
        row.account = { id: 1901, login: '../foreign', type: 'Organization' };
      if (kind === 'bad-permission') row.permissions = { contents: 'owner' };
      fetchMock.mockResolvedValueOnce(json({ installations: [row] }));
      fetchMock.mockResolvedValueOnce(
        json({
          repositories: [
            {
              id: 2901,
              name: 'repo',
              full_name:
                kind === 'bad-repository' ? 'foreign/repo' : 'd1-a/repo',
              private: true,
            },
          ],
        }),
      );
      fetchMock.mockResolvedValueOnce(
        json(kind === 'bad-profile' ? {} : { id: 3901, login: 'actual-user' }),
      );
      await expect(
        service.verifyUserInstallation('synthetic-token', '901'),
      ).rejects.toThrow('verification unavailable');
      expect(repo.save).not.toHaveBeenCalled();
    },
  );

  it('denies before transport if current creator authority is absent', async () => {
    authorization.currentActor.mockResolvedValue({
      ...actor,
      isSuperAdmin: false,
    });
    await expect(
      service.verifyUserInstallation('synthetic-token', '901'),
    ).rejects.toThrow('creation authority');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('serializes transport failures safely', async () => {
    fetchMock.mockRejectedValueOnce(new Error('private-provider-token-canary'));
    await expect(
      service.verifyUserInstallation('synthetic-token', '901'),
    ).rejects.toThrow('GitHub installation verification unavailable');
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('requires an actual one-use proof, current actor and persisted own mapping before save', async () => {
    const payload = await proof();
    await expect(
      service.handleInstallationEvent({ ...payload }, actor.organizationId),
    ).rejects.toThrow('Verified installation');
    const mapped = {
      id: randomUUID(),
      organizationId: actor.organizationId,
      type: IntegrationType.GITHUB,
      installationId: '901',
      accountLogin: 'd1-a',
      accountType: 'Organization',
      isActive: true,
      isLegacyOAuth: false,
      config: { repositories: [] },
    };
    repo.findOne.mockResolvedValue(mapped);
    repo.save.mockImplementation((value: unknown) => Promise.resolve(value));
    payload.installation.id = 902;
    payload.repositories![0].full_name = 'foreign/altered';
    const result = await service.handleInstallationEvent(
      payload,
      actor.organizationId,
    );
    expect(result?.installationId).toBe('901');
    expect(mapped.config.repositories).toEqual(['d1-a/repo']);
    expect(repo.findOne).toHaveBeenCalledWith({
      where: {
        organizationId: actor.organizationId,
        type: IntegrationType.GITHUB,
        installationId: '901',
      },
      lock: { mode: 'pessimistic_write' },
    });
    await expect(
      service.handleInstallationEvent(payload, actor.organizationId),
    ).rejects.toThrow('Verified installation');
    expect(repo.save).toHaveBeenCalledTimes(1);
  });

  it.each(['absent', 'inactive', 'legacy', 'changed-account'])(
    'refuses an %s persisted mapping without provisioning or reactivation',
    async (kind) => {
      const payload = await proof();
      repo.findOne.mockResolvedValue(
        kind === 'absent'
          ? null
          : {
              accountLogin: kind === 'changed-account' ? 'foreign' : 'd1-a',
              accountType: 'Organization',
              isActive: kind !== 'inactive',
              isLegacyOAuth: kind === 'legacy',
              config: {},
            },
      );
      await expect(
        service.handleInstallationEvent(payload, actor.organizationId),
      ).rejects.toThrow('mapping is required');
      expect(repo.save).not.toHaveBeenCalled();
    },
  );
});
