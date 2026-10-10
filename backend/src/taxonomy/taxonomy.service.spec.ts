import { unitAuthorityProvider } from '../../test/harness/unit-authorization';
import { TenantRepositoryFactory } from '../core/tenant';
import { Test, TestingModule } from '@nestjs/testing';
import { TaxonomyService } from './taxonomy.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Label } from './entities/label.entity';
import { Component } from './entities/component.entity';
import { IssueLabel } from './entities/issue-label.entity';
import { IssueComponent } from './entities/issue-component.entity';
import { PROJECT_QUERY_TOKEN } from '../projects';
import { PROJECT_MEMBER_QUERY_TOKEN } from '../membership/constants/membership.tokens';
import { ISSUE_QUERY_TOKEN } from '../issues';
import { AuditLogsService } from '../audit/audit-logs.service';

describe('TaxonomyService', () => {
  let service: TaxonomyService;

  const mockRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    remove: jest.fn(),
  };

  const mockProjectsQuery = {
    findById: jest.fn(),
    findByKey: jest.fn(),
    findForUser: jest.fn(),
  };
  const mockMembersService = { getUserRole: jest.fn() };
  const mockIssuesService = { findOne: jest.fn() };
  const mockAuditLogsService = { log: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        unitAuthorityProvider,
        {
          provide: TenantRepositoryFactory,
          useValue: { create: (repository: unknown) => repository },
        },
        TaxonomyService,
        { provide: getRepositoryToken(Label), useValue: mockRepo },
        { provide: getRepositoryToken(Component), useValue: mockRepo },
        { provide: getRepositoryToken(IssueLabel), useValue: mockRepo },
        { provide: getRepositoryToken(IssueComponent), useValue: mockRepo },
        { provide: PROJECT_QUERY_TOKEN, useValue: mockProjectsQuery },
        { provide: PROJECT_MEMBER_QUERY_TOKEN, useValue: mockMembersService },
        { provide: ISSUE_QUERY_TOKEN, useValue: mockIssuesService },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
      ],
    }).compile();

    service = module.get<TaxonomyService>(TaxonomyService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
