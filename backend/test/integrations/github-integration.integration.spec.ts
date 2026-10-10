import { TenantRepositoryFactory } from '../../src/core/tenant/tenant-repository.factory';
import { unitAuthorityProvider } from '../harness/unit-authorization';
import { RateLimitService } from '../../src/integrations/services/rate-limit.service';
import { TokenManagerService } from '../../src/integrations/services/token-manager.service';
import { ENCRYPTION_SERVICE_TOKEN } from '../../src/common/constants/encryption.tokens';
import { UsersService } from '../../src/users/users.service';
import { ISSUE_COMMAND_TOKEN } from '../../src/issues';
import { GitHubIssueLinkService } from '../../src/integrations/services/github-issue-link.service';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { GitHubIntegrationService } from '../../src/integrations/services/github-integration.service';
import {
  Integration,
  IntegrationType,
} from '../../src/integrations/entities/integration.entity';
import { ExternalData } from '../../src/integrations/entities/external-data.entity';
import { SearchIndex } from '../../src/integrations/entities/search-index.entity';

describe('GitHubIntegrationService (bounded service composition; synthetic persistence/transport)', () => {
  let service: GitHubIntegrationService;

  const mockIntegrationRepo = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  const mockExternalDataRepo = {
    findOne: jest.fn(),
    create: jest
      .fn()
      .mockImplementation(
        (dto: Partial<ExternalData>): Partial<ExternalData> => dto,
      ),
    save: jest.fn(),
  };

  const mockSearchIndexRepo = {
    findOne: jest.fn(),
    create: jest
      .fn()
      .mockImplementation(
        (dto: Partial<SearchIndex>): Partial<SearchIndex> => dto,
      ),
    save: jest.fn(),
  };

  let module: TestingModule;
  const originalFetch = global.fetch;

  afterEach(async () => {
    global.fetch = originalFetch;
    await module?.close();
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    module = await Test.createTestingModule({
      providers: [
        unitAuthorityProvider,
        {
          provide: TenantRepositoryFactory,
          useValue: { create: (repository: unknown) => repository },
        },
        {
          provide: RateLimitService,
          useValue: { executeWithRetry: (fn: () => Promise<unknown>) => fn() },
        },
        {
          provide: TokenManagerService,
          useValue: {
            executeWithTokenRefresh: (
              _id: string,
              fn: (token: string) => Promise<unknown>,
            ) => fn('synthetic-token'),
          },
        },
        {
          provide: ENCRYPTION_SERVICE_TOKEN,
          useValue: { decrypt: (token: string) => token },
        },
        { provide: UsersService, useValue: {} },
        { provide: ISSUE_COMMAND_TOKEN, useValue: {} },
        { provide: GitHubIssueLinkService, useValue: {} },

        GitHubIntegrationService,
        {
          provide: getRepositoryToken(Integration),
          useValue: mockIntegrationRepo,
        },
        {
          provide: getRepositoryToken(ExternalData),
          useValue: mockExternalDataRepo,
        },
        {
          provide: getRepositoryToken(SearchIndex),
          useValue: mockSearchIndexRepo,
        },
      ],
    }).compile();

    service = module.get<GitHubIntegrationService>(GitHubIntegrationService);

    // Mock fetch globally
    global.fetch = jest.fn();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('syncRepositories', () => {
    it('should fetch and persist each explicitly configured repository', async () => {
      const integration = {
        id: '1',
        type: IntegrationType.GITHUB,
        authConfig: { accessToken: 'token' },
        config: { repositories: ['org/repo1', 'org/repo2'] },
      } as unknown as Integration;

      mockIntegrationRepo.findOne.mockResolvedValue(integration);

      // Controlled fetch responses; never contact GitHub.
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              id: 1,
              name: 'repo1',
              full_name: 'org/repo1',
              html_url: 'https://synthetic.invalid/repo1',
              owner: { login: 'org' },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              id: 2,
              name: 'repo2',
              full_name: 'org/repo2',
              html_url: 'https://synthetic.invalid/repo2',
              owner: { login: 'org' },
            }),
        });

      const repos = await service.syncRepositories('1');
      expect(repos.map((repo) => repo.full_name)).toEqual([
        'org/repo1',
        'org/repo2',
      ]);

      expect(global.fetch).toHaveBeenCalledTimes(2);
      expect(mockExternalDataRepo.save).toHaveBeenCalledTimes(2);
    });

    it('should handle API errors', async () => {
      const integration = {
        id: '1',
        type: IntegrationType.GITHUB,
        authConfig: { accessToken: 'token' },
        config: { repositories: ['org/repo1'] },
      } as unknown as Integration;

      mockIntegrationRepo.findOne.mockResolvedValue(integration);

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 401,
      });

      await expect(service.syncRepositories('1')).rejects.toThrow();
    });
  });
});
