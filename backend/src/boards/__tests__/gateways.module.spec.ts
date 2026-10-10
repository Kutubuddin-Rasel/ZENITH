import { AuthUserRepository } from '../../auth/repositories/abstract/auth-user.repository.abstract';
import { TargetAuthorizationService } from '../../core/auth/authorization/target-authorization.service';
import { AuthorizationTargetReader } from '../../core/auth/authorization/authorization-target';
import { ClsModule } from 'nestjs-cls';
import { TenantModule } from '../../core/tenant';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { AuthTokensModule } from '../../auth/modules/auth-tokens.module';
import { TokenService } from '../../auth/services/tokens/token.service';
import { TokenBlacklistService } from '../../auth/services/token-blacklist.service';
import { SessionsService } from '../../auth/sessions.service';
import { UserSessionRepository } from '../../auth/repositories/abstract/user-session.repository.abstract';
import { ACCOUNT_LOCKOUT_POLICY_TOKEN, TOKEN_VERIFIER_TOKEN } from '../../auth';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AuditLogsService } from '../../audit/audit-logs.service';
import { CacheModule } from '../../cache/cache.module';
import {
  CACHE_INVALIDATOR_TOKEN,
  CACHE_STORE_TOKEN,
} from '../../cache/constants/cache.tokens';
import { BoardRepository } from '../../database/repositories/board.repository';
import { BoardColumnRepository } from '../../database/repositories/board-column.repository';
import { IssueRepository } from '../../database/repositories/issue.repository';
import { ProjectRepository } from '../../database/repositories/project.repository';
import {
  AuthenticatedSocket,
  BoardGateway,
} from '../../gateways/board.gateway';
import { GatewaysModule } from '../../gateways/gateways.module';
import { WsSessionStore } from '../../gateways/ws-session.store';
import { PROJECT_MEMBER_QUERY_TOKEN, ProjectRole } from '../../membership';
import { ProjectMember } from '../../membership/entities/project-member.entity';
import { AbstractProjectMemberRepository } from '../../membership/repositories/abstract/project-member.repository.abstract';
import { ProjectMemberQueryService } from '../../membership/services/project-member-query.service';
import {
  RBAC_PERMISSION_POLICY_TOKEN,
  RBAC_ROLE_QUERY_TOKEN,
} from '../../rbac';
import {
  CSRF_AUDITOR_TOKEN,
  CSRF_CONFIG_TOKEN,
  CSRF_RATE_LIMITER_TOKEN,
  CSRF_REQUEST_CONTEXT_TOKEN,
  CSRF_TOKEN_QUERY_TOKEN,
} from '../../security/csrf/constants/csrf.tokens';
import { WorkflowsModule } from '../../workflows/workflows.module';
import { BoardsModule } from '../boards.module';
import { BOARD_ACCESS_TOKEN } from '../constants/boards.tokens';
import { Board } from '../entities/board.entity';
import { WorkflowLookupPort } from '../ports/workflow-lookup.port';
import { BoardAccessService } from '../services/board-access.service';
import { BoardOrderingService } from '../services/board-ordering.service';

// Real module bindings, authorization, membership queries and session store.
// Only persistence/cache/workflow I/O are fixtures; this is not DB/RLS or
// network-level authentication proof (those require the integration harness).
describe('Boards / Gateways provider composition and room authorization', () => {
  let module: TestingModule;
  let gateway: BoardGateway;
  let sessions: WsSessionStore;
  const boards = new Map<string, Board>();
  const memberships = new Map<string, ProjectMember>();
  const cache = new Map<string, unknown>();
  const secret = 'p0-a1-local-test-secret';

  function socket(userId = 'member-a', token?: string) {
    const transport = {
      id: 'test-socket',
      data: {
        user: {
          id: userId,
          email: 'member@example.test',
          roles: [],
          organizationId: '11111111-1111-4111-8111-111111111111',
        },
      },
      handshake: { auth: { token }, headers: {} },
      join: jest.fn(),
      emit: jest.fn(),
      disconnect: jest.fn(),
    };
    // Only the Socket.IO methods used by these handlers are simulated.
    return { transport, client: transport as unknown as AuthenticatedSocket };
  }

  beforeEach(async () => {
    boards.clear();
    memberships.clear();
    cache.clear();
    boards.set(
      'board-a',
      Object.assign(new Board(), { id: 'board-a', projectId: 'project-org-a' }),
    );
    boards.set(
      'board-b',
      Object.assign(new Board(), { id: 'board-b', projectId: 'project-org-b' }),
    );
    memberships.set(
      'project-org-a:member-a',
      Object.assign(new ProjectMember(), {
        projectId: 'project-org-a',
        userId: 'member-a',
        roleName: ProjectRole.MEMBER,
      }),
    );
    memberships.set(
      'project-org-b:member-b',
      Object.assign(new ProjectMember(), {
        projectId: 'project-org-b',
        userId: 'member-b',
        roleName: ProjectRole.MEMBER,
      }),
    );
    const boardRepo = {
      findOne: jest.fn<
        ReturnType<BoardRepository['findOne']>,
        Parameters<BoardRepository['findOne']>
      >((options) =>
        Promise.resolve(boards.get(String(options.where?.['id'])) ?? null),
      ),
    };
    const memberRepo = {
      findOne: (projectId: string, userId: string) =>
        Promise.resolve(memberships.get(`${projectId}:${userId}`) ?? null),
    };
    const externalProviders = [
      {
        provide: TargetAuthorizationService,
        useClass: TargetAuthorizationService,
      },
      { provide: AuthorizationTargetReader, useValue: {} },
      { provide: BoardRepository, useValue: boardRepo },
      { provide: AbstractProjectMemberRepository, useValue: memberRepo },
      {
        provide: PROJECT_MEMBER_QUERY_TOKEN,
        useClass: ProjectMemberQueryService,
      },
      { provide: EventEmitter2, useValue: new EventEmitter2() },
      // Uncalled dependencies of other board commands / HTTP guards. Missing
      // methods throw if these tests accidentally reach those paths.
      ...[
        DataSource,
        BoardColumnRepository,
        IssueRepository,
        ProjectRepository,
        AuditLogsService,
        RBAC_PERMISSION_POLICY_TOKEN,
        RBAC_ROLE_QUERY_TOKEN,
        CSRF_AUDITOR_TOKEN,
        CSRF_CONFIG_TOKEN,
        CSRF_RATE_LIMITER_TOKEN,
        CSRF_REQUEST_CONTEXT_TOKEN,
        CSRF_TOKEN_QUERY_TOKEN,
      ].map((provide) => ({ provide, useValue: {} })),
    ];
    @Global()
    @Module({
      providers: externalProviders,
      exports: externalProviders.map((p) => p.provide),
    })
    class PersistenceFixtureModule {}

    @Module({
      providers: [{ provide: WorkflowLookupPort, useValue: {} }],
      exports: [WorkflowLookupPort],
    })
    class WorkflowFixtureModule {}

    @Module({
      providers: [
        {
          provide: CACHE_STORE_TOKEN,
          useValue: {
            get: (key: string) =>
              Promise.resolve(structuredClone(cache.get(key) ?? null)),
            set: (key: string, value: unknown) => {
              cache.set(key, structuredClone(value));
              return Promise.resolve(true);
            },
            del: (key: string) => Promise.resolve(cache.delete(key)),
          },
        },
        { provide: CACHE_INVALIDATOR_TOKEN, useValue: {} },
      ],
      exports: [CACHE_STORE_TOKEN, CACHE_INVALIDATOR_TOKEN],
    })
    class CacheFixtureModule {}

    @Module({
      imports: [JwtModule.register({ secret })],
      providers: [
        TokenService,
        SessionsService,
        { provide: TOKEN_VERIFIER_TOKEN, useExisting: TokenService },
        {
          provide: ConfigService,
          useValue: new ConfigService({ JWT_SECRET: secret }),
        },
        {
          provide: AuthUserRepository,
          useValue: {
            findById: (id: string) =>
              Promise.resolve({
                id,
                email: 'member@example.test',
                organizationId: '11111111-1111-4111-8111-111111111111',
                name: 'Member',
                isActive: true,
                isSuperAdmin: false,
                passwordVersion: 1,
              }),
          },
        },
        {
          provide: UserSessionRepository,
          useValue: {
            findById: () =>
              Promise.resolve({
                id: 'board-session',
                userId: 'member-a',
                expiresAt: new Date(Date.now() + 3600000),
              }),
          },
        },
        {
          provide: TokenBlacklistService,
          useValue: { isBlacklisted: () => Promise.resolve(false) },
        },
        {
          provide: ACCOUNT_LOCKOUT_POLICY_TOKEN,
          useValue: { isLocked: () => Promise.resolve(false) },
        },
      ],
      exports: [TOKEN_VERIFIER_TOKEN, JwtModule],
    })
    class TokensFixtureModule {}

    module = await Test.createTestingModule({
      imports: [
        ClsModule.forRoot({ global: true }),
        TenantModule,
        PersistenceFixtureModule,
        GatewaysModule,
      ],
    })
      .overrideModule(AuthTokensModule)
      .useModule(TokensFixtureModule)
      .overrideModule(WorkflowsModule)
      .useModule(WorkflowFixtureModule)
      .overrideModule(CacheModule)
      .useModule(CacheFixtureModule)
      .overrideProvider(ConfigService)
      .useValue(new ConfigService({ JWT_SECRET: secret }))
      .compile();
    await module.init();
    gateway = module.get(BoardGateway);
    sessions = module.get(WsSessionStore);
  });

  afterEach(async () => {
    await module?.close();
  });

  it('boots the registered gateway and Boards-owned access binding without a replacement authorization provider', () => {
    const owner = module.select(BoardsModule);
    const access = owner.get<BoardAccessService>(BOARD_ACCESS_TOKEN, {
      strict: true,
    });
    expect(access).toBeInstanceOf(BoardAccessService);
    expect(access).toBe(owner.get(BoardAccessService, { strict: true }));
    expect(
      module.select(GatewaysModule).get(BoardGateway, { strict: true }),
    ).toBe(gateway);
    expect(owner.get(BoardOrderingService, { strict: true })).toBeInstanceOf(
      BoardOrderingService,
    );
    expect(module.get(PROJECT_MEMBER_QUERY_TOKEN)).toBeInstanceOf(
      ProjectMemberQueryService,
    );
  });

  it('joins a member to the unchanged board room and tracks the subscription', async () => {
    const { client, transport } = socket();
    await expect(
      gateway.handleJoinBoard(client, { boardId: 'board-a' }),
    ).resolves.toEqual({ event: 'joined', room: 'board:board-a' });
    expect(transport.join).toHaveBeenCalledWith('board:board-a');
    expect(await sessions.getRooms('member-a')).toEqual(['board:board-a']);
  });

  it.each([
    ['missing board', 'missing', 'member-a'],
    ['non-member', 'board-a', 'outsider'],
    ['member of another tenant project', 'board-b', 'member-a'],
  ])(
    'rejects %s with the same generic denial and no subscription',
    async (_case, boardId, userId) => {
      const { client, transport } = socket(userId);
      await expect(
        gateway.handleJoinBoard(client, { boardId }),
      ).rejects.toThrow('Access denied to this board');
      expect(transport.join).not.toHaveBeenCalled();
      expect(await sessions.getRooms(userId)).toEqual([]);
    },
  );

  it.each([false, true])(
    'revalidates stored rooms on reconnect (membership removed: %s)',
    async (removed) => {
      await gateway.handleJoinBoard(socket().client, { boardId: 'board-a' });
      await sessions.trackRoom('member-a', 'board:board-b');
      await sessions.trackRoom('member-a', 'board:missing');
      if (removed) memberships.delete('project-org-a:member-a');
      const token = module.get(JwtService).sign(
        {
          userId: 'member-a',
          organizationId: '11111111-1111-4111-8111-111111111111',
          email: 'member@example.test',
          name: 'Member',
          isSuperAdmin: false,
          purpose: 'access',
          sessionId: 'board-session',
          passwordVersion: 1,
          jti: 'board-jti',
        },
        { expiresIn: 900 },
      );
      const { client, transport } = socket('untrusted', token);
      await gateway.handleConnection(client);
      expect(transport.disconnect).not.toHaveBeenCalled();
      expect(client.data.user.id).toBe('member-a');
      expect(await sessions.getRooms('member-a')).toEqual(
        removed ? [] : ['board:board-a'],
      );
      if (removed) {
        expect(transport.join).not.toHaveBeenCalled();
        expect(transport.emit).not.toHaveBeenCalled();
        await expect(
          gateway.handleJoinBoard(client, { boardId: 'board-a' }),
        ).rejects.toThrow('Access denied to this board');
      } else {
        expect(transport.join).toHaveBeenCalledTimes(1);
        expect(transport.join).toHaveBeenCalledWith('board:board-a');
        expect(transport.emit).toHaveBeenCalledWith('rooms:restored', {
          rooms: ['board:board-a'],
          count: 1,
          timestamp: expect.any(String) as unknown,
        });
      }
    },
  );
});
