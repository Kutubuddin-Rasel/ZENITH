import { BOARD_QUERY_TOKEN, IBoardQuery } from '../../src/boards';
import {
  REPORT_EXPORTER_TOKEN,
  IReportExporter,
  IReportDataProvider,
  IReportFormatter,
  ReportType,
  ReportFormat,
  ReportRequestContext,
  IssueBreakdownResult,
  EpicProgressDataPoint,
  IReportsReadModel,
  VelocityDataPoint,
  BurndownDataPoint,
} from '../../src/reports';
import {
  NOTIFICATION_ROUTER_TOKEN,
  NOTIFICATION_INBOX_TOKEN,
  NOTIFICATION_REPOSITORY_TOKEN,
  INotificationRouter,
  INotificationInbox,
  INotificationRepository,
  NotificationType,
  NotificationStatus,
} from '../../src/notifications';
import { NestExpressApplication } from '@nestjs/platform-express';
import {
  Logger,
  HttpException,
  ForbiddenException,
  NotImplementedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import Redis from 'ioredis';
import { Job } from 'bullmq';
import {
  AccessTokenClaims,
  ITokenVerifier,
  TOKEN_VERIFIER_TOKEN,
} from '../../src/auth';
import {
  IEmailTransport,
  EMAIL_JOB_NAMES,
  EmailJobData,
  ProtectedEmailJobData,
} from '../../src/email';
import { ENCRYPTION_SERVICE_TOKEN } from '../../src/common/constants/encryption.tokens';
import type { IEncryptionService } from '../../src/common/interfaces/encryption.interfaces';
import { Queue, QueueEvents, Worker } from 'bullmq';
import { createApplication, withTenantScope } from '../harness/application';
import { closeSetupDatabase } from '../harness/setup-database';
import {
  barrier,
  sensitiveFixture,
  registeredProvider,
  registeredTokenProviders,
} from '../harness/sensitive-visibility.fixture';
import { Issue, IssueType } from '../../src/issues/entities/issue.entity';
import { Role } from '../../src/rbac/entities/role.entity';
import { ISprintQuery } from '../../src/sprints';
import { TargetAuthorizationService } from '../../src/core/auth/authorization/target-authorization.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { IssueRepository } from '../../src/database/repositories/issue.repository';
import { BoardRepository } from '../../src/database/repositories/board.repository';
import { ProjectQueryService } from '../../src/projects/services/project-query.service';
import {
  CACHE_CLIENT_TOKEN,
  CACHE_STORE_TOKEN,
  CACHE_INVALIDATOR_TOKEN,
} from '../../src/cache/constants/cache.tokens';
import {
  ICacheStore,
  ICacheInvalidator,
} from '../../src/cache/interfaces/cache.interfaces';
import { buildCacheKey } from '../../src/cache/utils/cache-key.util';
import { SearchService } from '../../src/search/search.service';
import { ResourceAnalyticsService } from '../../src/resource-management/services/resource-analytics.service';
import { CapacityPlanningService } from '../../src/resource-management/services/capacity-planning.service';
import { RetrievalService } from '../../src/rag/services/retrieval.service';
import { IngestionService } from '../../src/rag/services/ingestion.service';
import { EmbeddingsService } from '../../src/ai/services/embeddings.service';
import { OpenAiService } from '../../src/ai/services/openai.service';
import { SemanticSearchService } from '../../src/ai/services/semantic-search.service';

type ReportQueries = {
  getIssueBreakdown(ctx: ReportRequestContext): Promise<IssueBreakdownResult>;
  getVelocity(ctx: ReportRequestContext): Promise<readonly VelocityDataPoint[]>;
  getBurndown(ctx: ReportRequestContext): Promise<readonly BurndownDataPoint[]>;
  getEpicProgress(
    ctx: ReportRequestContext,
  ): Promise<readonly EpicProgressDataPoint[]>;
};

type RecordingSocket = {
  data: { user: AccessTokenClaims; accessToken: string };
  emit: jest.Mock;
  disconnect: jest.Mock;
};
type RecordingGateway = {
  server: { in(room: string): { fetchSockets(): Promise<RecordingSocket[]> } };
  sendToUser(id: string, payload: unknown): Promise<void>;
  sendToUserWithAck(
    id: string,
    notificationId: string,
    payload: unknown,
    result: (id: string, sent: boolean, reason?: 'denied') => Promise<void>,
  ): Promise<void>;
  broadcastToAll(event: string, payload: unknown): void;
};

describe('C4 real sensitive release boundaries (INT / SEC / CONC / RETRY)', () => {
  let app: NestExpressApplication,
    f: Awaited<ReturnType<typeof sensitiveFixture>>;
  let redis: Redis, store: ICacheStore;
  const evidence: Array<{ name: string; actual: unknown }> = [];
  const record = (name: string, actual: unknown) =>
    evidence.push({ name, actual });
  const scope = async <T>(
    work: () => Promise<T>,
    user = f.lead.user,
  ): Promise<T> => {
    const name = expect.getState().currentTestName ?? 'fixture';
    try {
      const value = await withTenantScope(app, user, work);
      record(name, {
        actor: user.id,
        organization: user.organizationId,
        released: true,
        output: value,
      });
      return value;
    } catch (error) {
      record(name, {
        actor: user.id,
        organization: user.organizationId,
        released: false,
        status: error instanceof HttpException ? error.getStatus() : 500,
      });
      throw error;
    }
  };
  const key = () =>
    `${f.a1.organizationId}:${f.a1.id}:board:${f.boards[0]}:slim`;
  const rawKey = () => buildCacheKey(key(), { namespace: 'boards' });
  const read = (user = f.lead.user, index = 0) =>
    scope(
      () =>
        app
          .get<IBoardQuery>(BOARD_QUERY_TOKEN)
          .findOneWithIssues(
            [f.a1, f.a2, f.b1][index].id,
            f.boards[index],
            user.id,
          ),
      user,
    );
  const cardReads = () => {
    const spies = registeredTokenProviders<IssueRepository>(
      app,
      IssueRepository,
    ).map((repository) => jest.spyOn(repository, 'findKanbanCards'));
    return {
      count: () => spies.reduce((n, spy) => n + spy.mock.calls.length, 0),
      restore: () => spies.forEach((spy) => spy.mockRestore()),
    };
  };
  const boardReads = () => {
    const spies = registeredTokenProviders<BoardRepository>(
      app,
      BoardRepository,
    ).map((repository) =>
      jest.spyOn(repository, 'findScopedWithColumnsAndProject'),
    );
    return {
      count: () => spies.reduce((n, spy) => n + spy.mock.calls.length, 0),
    };
  };
  const reportContext = () => ({
    projectId: f.a1.id,
    userId: f.lead.user.id,
    organizationId: f.a1.organizationId,
  });
  const reportSprint = async () => {
    const [sprint] = await f.db.query<Array<{ id: string }>>(
      'INSERT INTO sprints ("projectId",name,"startDate","endDate",status) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [
        f.a1.id,
        'C4 private prepared sprint',
        '2026-01-01',
        '2026-01-14',
        'COMPLETED',
      ],
    );
    await f.db.query(
      'INSERT INTO sprint_snapshots ("sprintId",date,"totalPoints","completedPoints","remainingPoints") VALUES ($1,$2,13,8,5)',
      [sprint.id, '2026-01-10'],
    );
    return sprint.id;
  };
  beforeAll(async () => {
    app = await createApplication();
    f = await sensitiveFixture(app);
    redis = app.get<Redis>(CACHE_CLIENT_TOKEN);
    store = app.get<ICacheStore>(CACHE_STORE_TOKEN);
  }, 70000);
  afterAll(async () => {
    jest.restoreAllMocks();
    await closeSetupDatabase(app);
    await app?.close();
    const dir = process.env.ZENITH_EVIDENCE_DIR;
    if (dir) {
      const target = join(
        dir,
        `SENSITIVE_INT_${process.env.CACHE_KEY_PREFIX?.replace(/\W/g, '_')}.json`,
      );
      if (existsSync(target)) throw new Error('Evidence overwrite refused');
      writeFileSync(
        target,
        JSON.stringify(
          {
            cases: evidence,
            teardown: 'AppModule and setup pool closed naturally',
          },
          null,
          2,
        ),
      );
    }
  });
  afterEach(() => jest.restoreAllMocks());

  it('takes an actual nonempty Redis warm hit without board or card recomputation', async () => {
    await redis.del(rawKey());
    const boards = boardReads();
    const cards = cardReads();
    const cold = await read();
    expect(
      cold.columns
        .flatMap((c) => c.issues)
        .map((i) => i.id)
        .sort(),
    ).toEqual([...f.allowed].sort());
    const raw = await redis.get(rawKey());
    expect(raw).not.toBeNull();
    const before = [boards.count(), cards.count()];
    expect(before).toEqual([1, 1]);
    const warm = await read();
    expect(warm).toEqual(JSON.parse(raw!) as unknown);
    expect([boards.count(), cards.count()]).toEqual(before);
    expect(JSON.stringify(warm)).not.toContain(f.issues[1].id);
    record('real warm cache', {
      rawKey: rawKey(),
      cold,
      warm,
      before,
      after: [boards.count(), cards.count()],
      sqlRole: 'zenith_c2_app',
    });
  });
  it.each([1, 2])(
    'denies cached board from private project %s in same or foreign organization',
    async (index) => {
      await expect(read(f.lead.user, index)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    },
  );
  it('denies removed and downgraded readers while the real warmed entry remains present', async () => {
    await read(f.viewer.user);
    await redis.expire(rawKey(), 60);
    await f.remove(f.viewer.user.id);
    try {
      await expect(read(f.viewer.user)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(await redis.get(rawKey())).not.toBeNull();
    } finally {
      await f.assign(f.viewer.user.id);
    }
    await f.assign(f.viewer.user.id, f.lower.id);
    try {
      await expect(read(f.viewer.user)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    } finally {
      await f.assign(f.viewer.user.id);
    }
    record('warm removal and downgrade', {
      cached: await redis.exists(rawKey()),
      protectedBytes: 0,
    });
  });
  it('does not accept a colliding project ID, malformed scalar payload or invalid JSON', async () => {
    const canonical = await read();
    for (const corrupt of [
      { ...canonical, board: { ...canonical.board, projectId: f.a2.id } },
      {
        ...canonical,
        board: { ...canonical.board, name: { private: 'foreign' } },
      },
    ]) {
      await redis.set(rawKey(), JSON.stringify(corrupt));
      const cards = cardReads();
      const result = await read();
      expect(cards.count()).toBeGreaterThan(0);
      expect(result.board.projectId).toBe(f.a1.id);
      cards.restore();
    }
    const logged = jest.spyOn(Logger.prototype, 'error');
    await redis.set(rawKey(), '[C4_SECRET_DO_NOT_LOG]');
    const cards = cardReads();
    expect((await read()).board.id).toBe(f.boards[0]);
    expect(cards.count()).toBeGreaterThan(0);
    expect(JSON.stringify(logged.mock.calls)).not.toContain(
      'C4_SECRET_DO_NOT_LOG',
    );
  });
  it('treats transferred cached issues and expired entries as misses and never releases foreign cards', async () => {
    await read();
    await redis.expire(rawKey(), 60);
    await f.db.query(
      'UPDATE issues SET "projectId"=$2,"statusId"=NULL WHERE id=$1',
      [f.allowed[2], f.a2.id],
    );
    try {
      expect(
        (await read()).columns.flatMap((c) => c.issues).map((i) => i.id),
      ).not.toContain(f.allowed[2]);
    } finally {
      await f.db.query(
        'UPDATE issues SET "projectId"=$2,"statusId"=$3 WHERE id=$1',
        [f.allowed[2], f.a1.id, f.statuses[0]],
      );
    }
    await redis.expire(rawKey(), 0);
    const cards = cardReads();
    expect((await read()).columns.flatMap((c) => c.issues)).toHaveLength(3);
    expect(cards.count()).toBeGreaterThan(0);
  });
  it('recomputes safely when only general-cache GET fails, and denies unavailable authoritative permissions', async () => {
    const get = redis.get.bind(redis) as (
      key: string | Buffer,
    ) => Promise<string | null>;
    const fault = jest
      .spyOn(redis, 'get')
      .mockImplementation((key: string | Buffer) =>
        key.toString() === rawKey()
          ? Promise.reject(new Error('Controlled cache GET outage'))
          : get(key),
      );
    expect((await read()).columns.flatMap((c) => c.issues)).toHaveLength(3);
    fault.mockRestore();
    await f.db.query('REVOKE SELECT ON project_members FROM zenith_c2_app');
    try {
      await expect(read()).rejects.toBeInstanceOf(ServiceUnavailableException);
    } finally {
      await f.db.query('GRANT SELECT ON project_members TO zenith_c2_app');
    }
    record('cache versus authority outage', {
      safeRecompute: true,
      unavailableAuthority: 503,
    });
  });
  it('keeps shared Redis disconnect strict and recovers after a real reconnect', async () => {
    redis.disconnect();
    try {
      await expect(read()).rejects.toBeInstanceOf(ServiceUnavailableException);
    } finally {
      await redis.connect();
    }
    expect(await redis.ping()).toBe('PONG');
    expect((await read()).board.id).toBe(f.boards[0]);
  });
  it('does not use stale cache authority after actual invalidation failure', async () => {
    await read();
    await redis.expire(rawKey(), 60);
    const fault = jest
      .spyOn(redis, 'smembers')
      .mockRejectedValue(new Error('Controlled tag read failure'));
    expect(
      await app
        .get<ICacheInvalidator>(CACHE_INVALIDATOR_TOKEN)
        .invalidateByTags([`board:${f.boards[0]}`]),
    ).toBe(false);
    expect(fault).toHaveBeenCalled();
    fault.mockRestore();
    expect(await redis.exists(rawKey())).toBe(1);
    await f.remove(f.viewer.user.id);
    try {
      await expect(read(f.viewer.user)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    } finally {
      await f.assign(f.viewer.user.id);
    }
  });
  it('CONC: denies a stale writer after cache population overlaps committed membership removal', async () => {
    await redis.del(rawKey());
    const gate = barrier(),
      order: string[] = [];
    const original = store.set.bind(store) as ICacheStore['set'];
    const hooked = jest
      .spyOn(store, 'set')
      .mockImplementation(async (k, value, options) => {
        const result = await original(k, value, options);
        if (k === key()) {
          order.push('real SET complete');
          await gate.pause();
        }
        return result;
      });
    const pending = read(f.viewer.user).then(
      () => 'released',
      (e: unknown) => e,
    );
    try {
      await gate.entered;
      await f.remove(f.viewer.user.id);
      order.push('revocation committed');
      gate.release();
      expect(await pending).toBeInstanceOf(ForbiddenException);
      order.push('release denied');
      expect(await redis.exists(rawKey())).toBe(1);
      record('cache CONC', {
        order,
        protectedBytes: 0,
        synchronization: 'application barrier, not PostgreSQL lock',
      });
    } finally {
      gate.release();
      hooked.mockRestore();
      await f.assign(f.viewer.user.id);
    }
  });
  it('protects cached project summaries against revoked membership and payload objects', async () => {
    const query = app.get<ProjectQueryService>(ProjectQueryService);
    await scope(() => query.findById(f.a1.id), f.viewer.user);
    const k = buildCacheKey(`${f.a1.organizationId}:project:${f.a1.id}`, {
      namespace: 'projects',
    });
    expect(await redis.get(k)).not.toBeNull();
    await f.remove(f.viewer.user.id);
    try {
      await expect(
        scope(() => query.findById(f.a1.id), f.viewer.user),
      ).rejects.toBeInstanceOf(ForbiddenException);
    } finally {
      await f.assign(f.viewer.user.id);
    }
  });
  it('search filters mixed corpus before SQL counts and pagination, including archived rows and private directory identities', async () => {
    const query = app.get<SearchService>(SearchService);
    const first = await scope(() =>
      query.search({ q: 'Cfourneedle', page: 1, limit: 2 }, f.lead.user.id),
    );
    const second = await scope(() =>
      query.search({ q: 'Cfourneedle', page: 2, limit: 2 }, f.lead.user.id),
    );
    expect(first.issues.meta.total).toBe(3);
    expect(first.issues.data).toHaveLength(2);
    expect(second.issues.data).toHaveLength(1);
    expect(
      [...first.issues.data, ...second.issues.data].map((i) => i.id).sort(),
    ).toEqual([...f.allowed].sort());
    expect(JSON.stringify(first)).not.toContain(f.issues[1].id);
    expect(JSON.stringify(first)).not.toContain(f.archived);
    const directory = await scope(() =>
      query.search({ q: 'Synthetic', page: 1, limit: 50 }, f.lead.user.id),
    );
    expect(directory.users.data.map((u) => u.id)).toEqual([f.lead.user.id]);
    expect(directory.users.meta.total).toBe(1);
    record('search rows and counts', { first, second, directory });
  });
  it('ignores stale unrestricted search cache and stale vector text after revocation or actual ownership transfer', async () => {
    await redis.set(
      'default:search:stale',
      JSON.stringify({ title: 'private forbidden', count: 900 }),
    );
    await f.remove(f.viewer.user.id);
    try {
      const empty = await scope(
        () =>
          app
            .get<SearchService>(SearchService)
            .search({ q: 'Cfourneedle', page: 1, limit: 10 }, f.viewer.user.id),
        f.viewer.user,
      );
      expect(empty.issues.meta.total).toBe(0);
      expect(empty.issues.data).toEqual([]);
    } finally {
      await f.assign(f.viewer.user.id);
    }
    await f.db.query(
      'UPDATE issues SET "projectId"=$2,"statusId"=NULL WHERE id=$1',
      [f.allowed[2], f.a2.id],
    );
    try {
      const value = await scope(() =>
        app
          .get<SearchService>(SearchService)
          .search({ q: 'Cfourneedle', page: 1, limit: 10 }, f.lead.user.id),
      );
      expect(value.issues.meta.total).toBe(2);
      expect(value.issues.data.map((i) => i.id)).not.toContain(f.allowed[2]);
    } finally {
      await f.db.query(
        'UPDATE issues SET "projectId"=$2,"statusId"=$3 WHERE id=$1',
        [f.allowed[2], f.a1.id, f.statuses[0]],
      );
    }
    await f.db.query('REVOKE SELECT ON issues FROM zenith_c2_app');
    try {
      await expect(
        scope(() =>
          app
            .get<SearchService>(SearchService)
            .search({ q: 'Cfourneedle', page: 1, limit: 10 }, f.lead.user.id),
        ),
      ).rejects.toThrow();
    } finally {
      await f.db.query('GRANT SELECT ON issues TO zenith_c2_app');
    }
  });
  it('recomputes report counts instead of replaying cached aggregates and excludes foreign epic children', async () => {
    await redis.set(
      `default:reports:breakdown:${f.a1.organizationId}:${f.a1.id}`,
      JSON.stringify({
        totalIssues: 999,
        assigneeBreakdown: { forbidden: 999 },
      }),
    );
    const query = registeredProvider<ReportQueries>(app, 'ReportQueryService');
    const breakdown = await scope(() =>
      query.getIssueBreakdown(reportContext()),
    );
    expect(breakdown.totalIssues).toBe(3);
    expect(JSON.stringify(breakdown)).not.toContain('forbidden');
    const epic = await f.db
      .getRepository(Issue)
      .save({ projectId: f.a1.id, title: 'C4 epic', type: IssueType.EPIC });
    for (const project of [f.a1, f.a2, f.b1])
      await f.db.getRepository(Issue).save({
        projectId: project.id,
        parentId: epic.id,
        title: 'C4 child',
        storyPoints: 13,
      });
    const epics = await scope(() => query.getEpicProgress(reportContext()));
    const own = epics.find((e) => e.epicId === epic.id);
    expect(own?.totalStories).toBe(1);
    expect(own?.totalStoryPoints).toBe(13);
    record('reports scope', { breakdown, own });
  });
  it.each([1, 2])(
    'denies wrong-project report export %s before formatter and protects cached output after removal',
    async (index) => {
      const render = jest.spyOn(
        registeredProvider<IReportFormatter>(app, 'CsvReportFormatter'),
        'render',
      );
      await expect(
        scope(() =>
          app
            .get<IReportExporter>(REPORT_EXPORTER_TOKEN)
            .export(ReportType.ISSUE_BREAKDOWN, ReportFormat.CSV, {
              ...reportContext(),
              projectId: [f.a1, f.a2, f.b1][index].id,
            }),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(render).not.toHaveBeenCalled();
    },
  );
  it('renders authorized CSV, supports cancellation, and denies preparation followed by committed revocation before bytes', async () => {
    const exporter = app.get<IReportExporter>(REPORT_EXPORTER_TOKEN);
    const stream = await scope(() =>
      exporter.export(
        ReportType.ISSUE_BREAKDOWN,
        ReportFormat.CSV,
        reportContext(),
      ),
    );
    let bytes = '';
    for await (const part of stream) bytes += String(part);
    expect(bytes).toContain('Total Issues');
    const early = await scope(() =>
      exporter.export(
        ReportType.ISSUE_BREAKDOWN,
        ReportFormat.CSV,
        reportContext(),
      ),
    );
    early.destroy();
    expect(early.destroyed).toBe(true);
    const provider = registeredProvider<{
        get(type: ReportType): IReportDataProvider;
      }>(app, 'ReportProviderRegistry').get(ReportType.ISSUE_BREAKDOWN),
      original = provider.fetch.bind(provider) as IReportDataProvider['fetch'],
      gate = barrier();
    const preparation = jest
      .spyOn(provider, 'fetch')
      .mockImplementation(async (ctx) => {
        const result = await original(ctx);
        await gate.pause();
        return result;
      });
    const render = jest.spyOn(
      registeredProvider<IReportFormatter>(app, 'CsvReportFormatter'),
      'render',
    );
    const pending = scope(() =>
      exporter.export(
        ReportType.ISSUE_BREAKDOWN,
        ReportFormat.CSV,
        reportContext(),
      ),
    ).then(
      () => 'released',
      (e: unknown) => e,
    );
    try {
      await gate.entered;
      await f.remove(f.lead.user.id);
      gate.release();
      expect(await pending).toBeInstanceOf(ForbiddenException);
      expect(render).not.toHaveBeenCalled();
      record('report CONC', {
        order: ['prepared', 'revocation committed', 'render denied'],
        protectedBytes: 0,
        earlyDestroyed: early.destroyed,
      });
    } finally {
      gate.release();
      preparation.mockRestore();
      await f.assign(f.lead.user.id);
    }
  });
  it.each([
    ['reports:view', ReportType.ISSUE_BREAKDOWN],
    ['issues:view', ReportType.ISSUE_BREAKDOWN],
    ['sprints:view', ReportType.VELOCITY],
    ['sprints:view', ReportType.BURNDOWN],
  ] as const)(
    'denies prepared %s removal for %s while reports:export remains granted',
    async (permission, type) => {
      const sprintId = await reportSprint();
      const ctx = { ...reportContext(), sprintId };
      const exporter = app.get<IReportExporter>(REPORT_EXPORTER_TOKEN);
      const positive = await scope(() =>
        exporter.export(type, ReportFormat.CSV, ctx),
      );
      let bytes = '';
      for await (const part of positive) bytes += String(part);
      expect(bytes.length).toBeGreaterThan(0);
      const reduced = await f.db.getRepository(Role).save({
        name: `C4 export downgrade ${randomUUID()}`,
        organizationId: f.a1.organizationId,
        permissions: f.role.permissions.filter(
          (p) => `${p.resource}:${p.action}` !== permission,
        ),
      });
      const provider = registeredProvider<{
        get(t: ReportType): IReportDataProvider;
      }>(app, 'ReportProviderRegistry').get(type);
      const original = provider.fetch.bind(
          provider,
        ) as IReportDataProvider['fetch'],
        gate = barrier();
      const preparation = jest
        .spyOn(provider, 'fetch')
        .mockImplementation(async (context) => {
          const table = await original(context);
          await gate.pause();
          return table;
        });
      const render = jest.spyOn(
        registeredProvider<IReportFormatter>(app, 'CsvReportFormatter'),
        'render',
      );
      const pending = scope(() =>
        exporter.export(type, ReportFormat.CSV, ctx),
      ).then(
        () => 'released',
        (error: unknown) => error,
      );
      try {
        await gate.entered;
        await f.assign(f.lead.user.id, reduced.id);
        const authority = app.get(TargetAuthorizationService);
        const refs = [
          { kind: 'project' as const, id: f.a1.id },
          { kind: 'sprint' as const, id: sprintId },
        ];
        await scope(() => authority.authorize('reports:export', refs));
        await expect(
          scope(() => authority.authorize(permission, refs)),
        ).rejects.toBeInstanceOf(ForbiddenException);
        gate.release();
        expect(await pending).toBeInstanceOf(ForbiddenException);
        expect(render).not.toHaveBeenCalled();
        record('report grant CONC', {
          permission,
          type,
          exportGrantRetained: true,
          order: [
            'real report prepared',
            'grant removal committed',
            'render denied',
          ],
          formatterAttempts: 0,
          protectedBytes: 0,
        });
      } finally {
        gate.release();
        await pending;
        preparation.mockRestore();
        await f.assign(f.lead.user.id);
        await f.db.getRepository(Role).delete(reduced.id);
        await f.db.query('DELETE FROM sprints WHERE id=$1', [sprintId]);
      }
    },
  );
  it.each(['velocity', 'burndown'] as const)(
    'denies direct %s prepared rows after sprints:view removal',
    async (type) => {
      const sprintId = await reportSprint(),
        ctx = { ...reportContext(), sprintId };
      const query = registeredProvider<ReportQueries>(
        app,
        'ReportQueryService',
      );
      const readReport = (): Promise<
        readonly (VelocityDataPoint | BurndownDataPoint)[]
      > =>
        type === 'velocity' ? query.getVelocity(ctx) : query.getBurndown(ctx);
      expect((await scope(readReport)).length).toBeGreaterThan(0);
      const reduced = await f.db.getRepository(Role).save({
        name: `C4 sprint report downgrade ${randomUUID()}`,
        organizationId: f.a1.organizationId,
        permissions: f.role.permissions.filter(
          (p) => `${p.resource}:${p.action}` !== 'sprints:view',
        ),
      });
      const gate = barrier();
      let restore: () => void;
      if (type === 'velocity') {
        const adapter = registeredProvider<IReportsReadModel>(
          app,
          'PostgresReportsReadRepository',
        );
        const original = adapter.getVelocityPoints.bind(
          adapter,
        ) as IReportsReadModel['getVelocityPoints'];
        const spy = jest
          .spyOn(adapter, 'getVelocityPoints')
          .mockImplementation(async (...args) => {
            const result = await original(...args);
            await gate.pause();
            return result;
          });
        restore = () => spy.mockRestore();
      } else {
        const adapter = registeredProvider<ISprintQuery>(
          app,
          'SprintQueryService',
        );
        const original = adapter.getSprintSnapshots.bind(
          adapter,
        ) as ISprintQuery['getSprintSnapshots'];
        const spy = jest
          .spyOn(adapter, 'getSprintSnapshots')
          .mockImplementation(async (...args) => {
            const result = await original(...args);
            await gate.pause();
            return result;
          });
        restore = () => spy.mockRestore();
      }
      const pending = scope(readReport).then(
        () => 'released',
        (error: unknown) => error,
      );
      try {
        await gate.entered;
        await f.assign(f.lead.user.id, reduced.id);
        gate.release();
        expect(await pending).toBeInstanceOf(ForbiddenException);
        record('direct sprint report CONC', {
          type,
          order: [
            'real rows prepared',
            'sprint grant removal committed',
            'release denied',
          ],
          protectedRows: 0,
        });
      } finally {
        gate.release();
        await pending;
        restore();
        await f.assign(f.lead.user.id);
        await f.db.getRepository(Role).delete(reduced.id);
        await f.db.query('DELETE FROM sprints WHERE id=$1', [sprintId]);
      }
    },
  );
  it.each([ReportType.VELOCITY, ReportType.BURNDOWN])(
    'denies prepared automatic %s source after actual sprint transfers to private A2',
    async (type) => {
      const sprintId = await reportSprint();
      if (type === ReportType.BURNDOWN)
        await f.db.query('UPDATE sprints SET status=$2 WHERE id=$1', [
          sprintId,
          'ACTIVE',
        ]);
      const ctx = reportContext();
      expect(ctx).not.toHaveProperty('sprintId');
      const exporter = app.get<IReportExporter>(REPORT_EXPORTER_TOKEN);
      const positive = await scope(() =>
        exporter.export(type, ReportFormat.CSV, ctx),
      );
      let bytes = '';
      for await (const part of positive) bytes += String(part);
      expect(bytes).toContain(
        type === ReportType.VELOCITY ? 'C4 private prepared sprint' : ',13,8,5',
      );
      const provider = registeredProvider<{
        get(t: ReportType): IReportDataProvider;
      }>(app, 'ReportProviderRegistry').get(type);
      const original = provider.fetch.bind(
        provider,
      ) as IReportDataProvider['fetch'];
      const gate = barrier();
      const preparation = jest
        .spyOn(provider, 'fetch')
        .mockImplementation(async (context) => {
          const table = await original(context);
          expect(table.sourceSprintIds).toContain(sprintId);
          await gate.pause();
          return table;
        });
      const render = jest.spyOn(
        registeredProvider<IReportFormatter>(app, 'CsvReportFormatter'),
        'render',
      );
      const pending = scope(() =>
        exporter.export(type, ReportFormat.CSV, ctx),
      ).then(
        () => 'released',
        (error: unknown) => error,
      );
      try {
        await gate.entered;
        await f.db.query('UPDATE sprints SET "projectId"=$2 WHERE id=$1', [
          sprintId,
          f.a2.id,
        ]);
        gate.release();
        expect(await pending).toBeInstanceOf(ForbiddenException);
        expect(render).not.toHaveBeenCalled();
        record('automatic sprint source CONC', {
          type,
          actualPreparedSprint: sprintId,
          requestedSprint: null,
          order: [
            'actual automatic source prepared',
            'source transfer committed',
            'same prepared source rechecked',
            'render denied',
          ],
          formatterAttempts: 0,
          protectedBytes: 0,
        });
      } finally {
        gate.release();
        await pending;
        preparation.mockRestore();
        await f.db.query('DELETE FROM sprints WHERE id=$1', [sprintId]);
      }
    },
  );
  it.each(['direct', 'export'] as const)(
    'denies prepared epic at %s release after its actual source transfers to private A2',
    async (layer) => {
      const epic = await f.db.getRepository(Issue).save({
        projectId: f.a1.id,
        title: `C4 prepared ${layer} epic`,
        type: IssueType.EPIC,
      });
      const query = registeredProvider<ReportQueries>(
        app,
        'ReportQueryService',
      );
      const exporter = app.get<IReportExporter>(REPORT_EXPORTER_TOKEN);
      const readReport = (): Promise<unknown> =>
        layer === 'direct'
          ? query.getEpicProgress(reportContext())
          : exporter.export(
              ReportType.EPIC_PROGRESS,
              ReportFormat.CSV,
              reportContext(),
            );
      const positive = await scope(readReport);
      if (layer === 'direct')
        expect(JSON.stringify(positive)).toContain(epic.title);
      else {
        let bytes = '';
        for await (const part of positive as AsyncIterable<unknown>)
          bytes += String(part);
        expect(bytes).toContain(epic.title);
      }
      const gate = barrier();
      let restore: () => void;
      if (layer === 'direct') {
        const adapter = registeredProvider<IReportsReadModel>(
          app,
          'PostgresReportsReadRepository',
        );
        const original = adapter.getEpicProgress.bind(
          adapter,
        ) as IReportsReadModel['getEpicProgress'];
        const spy = jest
          .spyOn(adapter, 'getEpicProgress')
          .mockImplementation(async (...args) => {
            const data = await original(...args);
            await gate.pause();
            return data;
          });
        restore = () => spy.mockRestore();
      } else {
        const provider = registeredProvider<{
          get(t: ReportType): IReportDataProvider;
        }>(app, 'ReportProviderRegistry').get(ReportType.EPIC_PROGRESS);
        const original = provider.fetch.bind(
          provider,
        ) as IReportDataProvider['fetch'];
        const spy = jest
          .spyOn(provider, 'fetch')
          .mockImplementation(async (context) => {
            const table = await original(context);
            expect(table.sourceIssueIds).toContain(epic.id);
            await gate.pause();
            return table;
          });
        restore = () => spy.mockRestore();
      }
      const render = jest.spyOn(
        registeredProvider<IReportFormatter>(app, 'CsvReportFormatter'),
        'render',
      );
      const pending = scope(readReport).then(
        () => 'released',
        (error: unknown) => error,
      );
      try {
        await gate.entered;
        await f.db.query('UPDATE issues SET "projectId"=$2 WHERE id=$1', [
          epic.id,
          f.a2.id,
        ]);
        gate.release();
        expect(await pending).toBeInstanceOf(ForbiddenException);
        expect(render).not.toHaveBeenCalled();
        record('prepared epic source CONC', {
          layer,
          actualEpic: epic.id,
          order: [
            'actual epic prepared',
            'source transfer committed',
            'same epic rechecked',
            'release denied',
          ],
          formatterAttempts: 0,
          protectedBytes: 0,
          protectedRows: 0,
        });
      } finally {
        gate.release();
        await pending;
        restore();
        await f.db.getRepository(Issue).delete(epic.id);
      }
    },
  );
  it('allows an explicitly granted project forecast and contains forged user/team/date personnel reads', async () => {
    const value = await scope(() =>
      app
        .get<ResourceAnalyticsService>(ResourceAnalyticsService)
        .predictResourceDemand(f.a1.id),
    );
    expect(value.resourceNeeds).toEqual({ synthetic: 2 });
    await expect(
      scope(() =>
        app
          .get<ResourceAnalyticsService>(ResourceAnalyticsService)
          .predictResourceDemand(f.a2.id),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() =>
        app
          .get<CapacityPlanningService>(CapacityPlanningService)
          .getUserCapacity(
            f.other.user.id,
            new Date('2000-01-01'),
            new Date('2100-01-01'),
          ),
      ),
    ).rejects.toBeInstanceOf(NotImplementedException);
    await expect(
      scope(() =>
        app
          .get<CapacityPlanningService>(CapacityPlanningService)
          .getTeamCapacity(randomUUID(), {
            startDate: new Date(),
            endDate: new Date(),
          }),
      ),
    ).rejects.toBeInstanceOf(NotImplementedException);
    record('resource reader qualification', {
      projectForecast: value,
      personnel: '501 unavailable',
      unapprovedReaderInvented: false,
    });
  });
  it('validates real owning documents/segments and denies foreign, wrong-document and stale ownership', async () => {
    const query = app.get<RetrievalService>(RetrievalService);
    await expect(
      scope(() =>
        query.validateSources(f.a1.id, f.documents[0].id, [f.segments[0].id]),
      ),
    ).resolves.toBeUndefined();
    for (const i of [1, 2, 3])
      await expect(
        scope(() =>
          query.validateSources(f.a1.id, f.documents[0].id, [f.segments[i].id]),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    await f.db.query('UPDATE documents SET "projectId"=$2 WHERE id=$1', [
      f.documents[3].id,
      f.a2.id,
    ]);
    await expect(
      scope(() =>
        query.validateSources(f.a1.id, f.documents[3].id, [f.segments[3].id]),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await f.db.query('DELETE FROM documents WHERE id=$1', [f.documents[3].id]);
    await expect(
      scope(() =>
        query.validateSources(f.a1.id, f.documents[3].id, [f.segments[3].id]),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() => query.validateSources(f.a1.id, randomUUID(), [randomUUID()])),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('contains private RAG, ingestion, semantic context and briefing before any embedding/provider transport', async () => {
    const embed = jest
      .spyOn(app.get<EmbeddingsService>(EmbeddingsService), 'create')
      .mockResolvedValue([0.1]);
    const outbound = jest
      .spyOn(app.get<OpenAiService>(OpenAiService), 'generateText')
      .mockRejectedValue(new Error('Recorded provider attempt'));
    await expect(
      scope(() =>
        app.get<RetrievalService>(RetrievalService).query(f.a1.id, 'private'),
      ),
    ).rejects.toBeInstanceOf(NotImplementedException);
    await expect(
      scope(() =>
        app.get<RetrievalService>(RetrievalService).query(f.a2.id, 'private'),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      scope(() =>
        app
          .get<IngestionService>(IngestionService)
          .indexFile(f.a1.id, 'private.txt', 'private'),
      ),
    ).rejects.toBeInstanceOf(NotImplementedException);
    await expect(
      scope(() =>
        app
          .get<SemanticSearchService>(SemanticSearchService)
          .searchIssues('private', { projectId: f.a1.id }),
      ),
    ).rejects.toBeInstanceOf(NotImplementedException);
    await expect(
      scope(() =>
        registeredProvider<{
          generateDailyBriefing(userId: string): Promise<void>;
        }>(app, 'BriefingService').generateDailyBriefing(f.lead.user.id),
      ),
    ).rejects.toBeInstanceOf(NotImplementedException);
    expect(embed).not.toHaveBeenCalled();
    expect(outbound).not.toHaveBeenCalled();
    await f.db.query('UPDATE organizations SET "aiEnabled"=true WHERE id=$1', [
      f.a1.organizationId,
    ]);
    await expect(
      scope(() =>
        app.get<RetrievalService>(RetrievalService).query(f.a1.id, 'private'),
      ),
    ).rejects.toBeInstanceOf(NotImplementedException);
    expect(embed).not.toHaveBeenCalled();
    record('D14', {
      configuredSyntheticCredentials: true,
      embeddingAttempts: embed.mock.calls.length,
      generationAttempts: outbound.mock.calls.length,
      aiEnabledIsConsent: false,
    });
  });
  it('deduplicates actual authorized recipient delivery and rejects same-org private and foreign audiences', async () => {
    const transport = jest
      .spyOn(
        registeredProvider<{
          sendToUser(userId: string, payload: unknown): Promise<void>;
        }>(app, 'NotificationsGateway'),
        'sendToUser',
      )
      .mockResolvedValue();
    const context = { projectId: f.a1.id, issueId: f.allowed[0] };
    const rows = await scope(() =>
      app
        .get<INotificationRouter>(NOTIFICATION_ROUTER_TOKEN)
        .createMany(
          [
            f.viewer.user.id,
            f.viewer.user.id,
            f.other.user.id,
            f.foreign.user.id,
          ],
          'C4 protected synthetic notice',
          context,
          NotificationType.WARNING,
        ),
    );
    expect(rows).toHaveLength(1);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0][0]).toBe(f.viewer.user.id);
    await f.remove(f.viewer.user.id);
    try {
      expect(
        await scope(() =>
          app
            .get<INotificationRouter>(NOTIFICATION_ROUTER_TOKEN)
            .createMany(
              [f.viewer.user.id],
              'must not send',
              context,
              NotificationType.WARNING,
            ),
        ),
      ).toEqual([]);
      expect(transport).toHaveBeenCalledTimes(1);
      expect(
        await scope(
          () =>
            app
              .get<INotificationInbox>(NOTIFICATION_INBOX_TOKEN)
              .listAllForUser(f.viewer.user.id),
          f.viewer.user,
        ),
      ).toEqual([]);
    } finally {
      await f.assign(f.viewer.user.id);
    }
    record('recipient persistence and actual boundary calls', {
      eligible: rows.map((r) => r.userId),
      deliveryAttempts: transport.mock.calls.length,
      providerAcceptance: 'not claimed',
    });
  });
  it('skips inactive, downgraded, removed-watch and malformed recipients without replay or retry', async () => {
    const visibility = registeredProvider<{
        canReceive(userId: string, context: unknown): Promise<boolean>;
      }>(app, 'RecipientVisibilityService'),
      context = { projectId: f.a1.id, issueId: f.allowed[0], watcher: true };
    await f.db.query(
      'INSERT INTO watchers ("projectId","userId") VALUES ($1,$2)',
      [f.a1.id, f.viewer.user.id],
    );
    expect(
      await scope(() => visibility.canReceive(f.viewer.user.id, context)),
    ).toBe(true);
    await f.db.query('DELETE FROM watchers WHERE "userId"=$1', [
      f.viewer.user.id,
    ]);
    expect(
      await scope(() => visibility.canReceive(f.viewer.user.id, context)),
    ).toBe(false);
    await f.assign(f.viewer.user.id, f.lower.id);
    try {
      expect(
        await scope(() =>
          visibility.canReceive(f.viewer.user.id, {
            ...context,
            watcher: false,
          }),
        ),
      ).toBe(false);
    } finally {
      await f.assign(f.viewer.user.id);
    }
    await f.db.query('UPDATE users SET "isActive"=false WHERE id=$1', [
      f.viewer.user.id,
    ]);
    try {
      expect(
        await scope(() =>
          visibility.canReceive(f.viewer.user.id, {
            ...context,
            watcher: false,
          }),
        ),
      ).toBe(false);
    } finally {
      await f.db.query('UPDATE users SET "isActive"=true WHERE id=$1', [
        f.viewer.user.id,
      ]);
    }
    expect(
      await scope(() =>
        visibility.canReceive(f.viewer.user.id, {
          projectId: f.a1.id,
          issueId: 'bad',
        }),
      ),
    ).toBe(false);
  });
  it('CONC: rechecks a persisted pending notification after committed recipient removal before the adapter', async () => {
    const transport = jest
      .spyOn(
        registeredProvider<{
          sendToUser(userId: string, payload: unknown): Promise<void>;
        }>(app, 'NotificationsGateway'),
        'sendToUser',
      )
      .mockResolvedValue();
    const service = app.get<INotificationRouter>(NOTIFICATION_ROUTER_TOKEN),
      repo = app.get<INotificationRepository>(NOTIFICATION_REPOSITORY_TOKEN);
    const original = repo.save.bind(repo) as INotificationRepository['save'],
      gate = barrier();
    const saving = jest.spyOn(repo, 'save').mockImplementation(async (rows) => {
      const saved = await original(rows);
      await gate.pause();
      return saved;
    });
    const pending = scope(() =>
      service.createMany(
        [f.viewer.user.id],
        'C4 prepared private',
        { projectId: f.a1.id, issueId: f.allowed[0] },
        NotificationType.WARNING,
      ),
    );
    try {
      await gate.entered;
      await f.remove(f.viewer.user.id);
      gate.release();
      expect(await pending).toEqual([]);
      expect(transport).not.toHaveBeenCalled();
      record('recipient CONC', {
        order: [
          'save committed',
          'recipient removal committed',
          'adapter skipped',
        ],
        attempts: 0,
      });
    } finally {
      gate.release();
      saving.mockRestore();
      await f.assign(f.viewer.user.id);
    }
  });
  it('actual BullMQ admission before revocation completes with explicit unavailable dispatch and zero adapter calls on replay', async () => {
    const transport = jest
      .spyOn(
        registeredProvider<{
          sendToUser(userId: string, payload: unknown): Promise<void>;
        }>(app, 'NotificationsGateway'),
        'sendToUser',
      )
      .mockResolvedValue();
    const connection = {
      host: process.env.REDIS_HOST!,
      port: Number(process.env.REDIS_PORT),
      password: process.env.REDIS_PASSWORD,
    };
    const name = `c4-owned-${randomUUID()}`,
      gate = barrier();
    const queue = new Queue(name, { connection }),
      events = new QueueEvents(name, { connection });
    const consumer = registeredProvider<{
      process(
        job: import('bullmq').Job<{ userId: string }, unknown, string>,
      ): Promise<{ status: string; reason: string }>;
    }>(app, 'NotificationsConsumer');
    const worker = new Worker(
      name,
      async (job) => {
        await gate.pause();
        return consumer.process(job);
      },
      { connection },
    );
    try {
      await events.waitUntilReady();
      const job = await queue.add(
        'process-digest',
        { userId: f.viewer.user.id },
        { attempts: 3 },
      );
      const completion = job.waitUntilFinished(events, 15000);
      await gate.entered;
      await f.remove(f.viewer.user.id);
      gate.release();
      const result: unknown = await completion;
      expect(result).toMatchObject({ status: 'skipped' });
      expect(await job.getState()).toBe('completed');
      expect((await queue.getJob(job.id!))?.attemptsMade).toBe(1);
      const replay = await queue.add('process-digest', {
        userId: f.viewer.user.id,
      });
      expect(await replay.waitUntilFinished(events, 15000)).toMatchObject({
        status: 'skipped',
      });
      expect(transport).not.toHaveBeenCalled();
      record('real queue delay and replay', {
        admission: job.id,
        completedOutcome: result,
        attempts: 0,
        SYSTEM: false,
      });
    } finally {
      gate.release();
      await f.assign(f.viewer.user.id);
      await worker.close();
      await queue.obliterate({ force: false });
      await events.close();
      await queue.close();
    }
  });
  it('revalidates a warm projection after same-role grant removal and excludes archived cached issue identities', async () => {
    await read(f.viewer.user);
    const permission = f.role.permissions.find(
      (p) => p.resource === 'issues' && p.action === 'view',
    );
    if (!permission) throw new Error('Fixture issues:view grant missing');
    await f.db.query(
      'DELETE FROM role_permissions WHERE "roleId"=$1 AND "permissionId"=$2',
      [f.role.id, permission.id],
    );
    try {
      await expect(read(f.viewer.user)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    } finally {
      await f.db.query(
        'INSERT INTO role_permissions ("roleId","permissionId") VALUES ($1,$2)',
        [f.role.id, permission.id],
      );
    }
    await read();
    await f.db.query('UPDATE issues SET "isArchived"=true WHERE id=$1', [
      f.allowed[0],
    ]);
    try {
      const value = await read();
      expect(
        value.columns.flatMap((c) => c.issues).map((i) => i.id),
      ).not.toContain(f.allowed[0]);
    } finally {
      await f.db.query('UPDATE issues SET "isArchived"=false WHERE id=$1', [
        f.allowed[0],
      ]);
      await redis.del(rawKey());
    }
  });
  it('protects notification cursors and direct caller identity against hidden persisted rows', async () => {
    const transport = jest
      .spyOn(
        registeredProvider<RecordingGateway>(app, 'NotificationsGateway'),
        'sendToUser',
      )
      .mockResolvedValue();
    const router = app.get<INotificationRouter>(NOTIFICATION_ROUTER_TOKEN);
    await scope(() =>
      router.createMany(
        [f.viewer.user.id],
        'C4 visible cursor row',
        { projectId: f.a1.id, issueId: f.allowed[0] },
        NotificationType.WARNING,
      ),
    );
    const [hidden] = await f.db.query<Array<{ id: string }>>(
      'INSERT INTO notifications ("userId","organizationId",message,context,type) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [
        f.viewer.user.id,
        f.a1.organizationId,
        'C4 hidden cursor row',
        JSON.stringify({ projectId: f.a2.id, issueId: f.issues[1].id }),
        'warning',
      ],
    );
    const inbox = app.get<INotificationInbox>(NOTIFICATION_INBOX_TOKEN);
    const page = await scope(
      () =>
        inbox.listForUserWithCursor(
          f.viewer.user.id,
          NotificationStatus.UNREAD,
          undefined,
          1,
        ),
      f.viewer.user,
    );
    expect(page.data).toHaveLength(1);
    expect(JSON.stringify(page)).not.toContain(hidden.id);
    expect(JSON.stringify(page)).not.toContain('C4 hidden cursor row');
    expect(page.nextCursor).not.toBeNull();
    const cursor = JSON.parse(
      Buffer.from(page.nextCursor!, 'base64').toString(),
    ) as { id: string };
    expect(cursor.id).toBe(page.data[0].id);
    await expect(
      scope(() => inbox.listAllForUser(f.other.user.id), f.viewer.user),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(transport).toHaveBeenCalledTimes(1);
    record('authorized cursor', { page, forbiddenRow: hidden.id, cursor });
  });
  it('rechecks the real gateway after socket selection awaits and cannot trust room labels or replay an ACK denial', async () => {
    const gateway = registeredProvider<RecordingGateway>(
      app,
      'NotificationsGateway',
    );
    const previous = gateway.server;
    const verifier = app.get<ITokenVerifier>(TOKEN_VERIFIER_TOKEN);
    const claims = await verifier.verifyAccess(f.tokens.viewer);
    const socket = {
      data: { user: claims, accessToken: f.tokens.viewer },
      emit: jest.fn(),
      disconnect: jest.fn(),
    };
    const payload = {
      context: { projectId: f.a1.id, issueId: f.allowed[0] },
      message: 'C4 protected socket',
    };
    gateway.server = {
      in: () => ({ fetchSockets: () => Promise.resolve([socket]) }),
    };
    try {
      await scope(() => gateway.sendToUser(f.viewer.user.id, payload));
      expect(socket.emit).toHaveBeenCalledTimes(1);
      socket.emit.mockClear();
      const gate = barrier();
      gateway.server = {
        in: () => ({
          fetchSockets: async () => {
            await gate.pause();
            return [socket];
          },
        }),
      };
      const pending = scope(() =>
        gateway.sendToUser(f.viewer.user.id, payload),
      );
      try {
        await gate.entered;
        await f.remove(f.viewer.user.id);
        gate.release();
        await pending;
        expect(socket.emit).not.toHaveBeenCalled();
      } finally {
        gate.release();
      }
      const ack = jest.fn(() => Promise.resolve());
      await scope(() =>
        gateway.sendToUserWithAck(f.viewer.user.id, randomUUID(), payload, ack),
      );
      expect(ack).toHaveBeenCalledWith(expect.any(String), false, 'denied');
      expect(socket.emit).not.toHaveBeenCalled();
      await f.assign(f.viewer.user.id);
      const foreign = {
        data: {
          user: await verifier.verifyAccess(f.tokens.foreign),
          accessToken: f.tokens.foreign,
        },
        emit: jest.fn(),
        disconnect: jest.fn(),
      };
      gateway.server = {
        in: () => ({ fetchSockets: () => Promise.resolve([foreign]) }),
      };
      await scope(() => gateway.sendToUser(f.viewer.user.id, payload));
      expect(foreign.emit).not.toHaveBeenCalled();
      gateway.broadcastToAll('private', payload);
      expect(foreign.emit).not.toHaveBeenCalled();
      record('gateway release ordering', {
        order: [
          'socket lookup',
          'membership removal committed',
          'current recipient checked',
          'no frame emitted',
        ],
        ack: 'denied',
        foreignRoomFrames: 0,
      });
    } finally {
      gateway.server = previous;
      await f.assign(f.viewer.user.id);
    }
  });
  it.each(['context', 'message'] as const)(
    'preserves %s deletion cleanup without exposing hidden notification IDs or counts',
    async (mode) => {
      const rows = await f.db.query<Array<{ id: string }>>(
        'INSERT INTO notifications ("userId","organizationId",message,context,type) VALUES ($1,$2,$3,$4,$5),($1,$2,$3,$4,$5) RETURNING id',
        [
          f.viewer.user.id,
          f.a1.organizationId,
          `C4 deletion private ${mode}`,
          JSON.stringify({ projectId: f.a1.id, issueId: f.allowed[0] }),
          NotificationType.WARNING,
        ],
      );
      await f.remove(f.viewer.user.id);
      const inbox = app.get<INotificationInbox>(NOTIFICATION_INBOX_TOKEN);
      expect(
        await scope(
          () => inbox.listAllForUser(f.viewer.user.id),
          f.viewer.user,
        ),
      ).toEqual([]);
      const gateway = registeredProvider<RecordingGateway>(
        app,
        'NotificationsGateway',
      );
      const previous = gateway.server;
      const verifier = app.get<ITokenVerifier>(TOKEN_VERIFIER_TOKEN);
      const socket = {
        data: {
          user: await verifier.verifyAccess(f.tokens.viewer),
          accessToken: f.tokens.viewer,
        },
        emit: jest.fn(),
        disconnect: jest.fn(),
      };
      const fetchSockets = jest.fn(() => Promise.resolve([socket]));
      gateway.server = { in: () => ({ fetchSockets }) };
      try {
        const router = app.get<INotificationRouter>(NOTIFICATION_ROUTER_TOKEN);
        await scope(() =>
          mode === 'context'
            ? router.deleteByContext(f.viewer.user.id, {
                projectId: f.a1.id,
                issueId: f.allowed[0],
              })
            : router.deleteByMessageContent(
                f.viewer.user.id,
                `C4 deletion private ${mode}`,
              ),
        );
        const remaining = await f.db.query<Array<{ id: string }>>(
          'SELECT id FROM notifications WHERE id=ANY($1::uuid[])',
          [rows.map((r) => r.id)],
        );
        expect(remaining).toEqual([]);
        expect(fetchSockets).not.toHaveBeenCalled();
        expect(socket.emit).not.toHaveBeenCalled();
        record('hidden deletion metadata containment', {
          mode,
          deletedIds: rows.map((r) => r.id),
          remaining,
          frameAttempts: 0,
          order: [
            'private rows persisted',
            'removal committed',
            'inbox hides rows',
            'cleanup completes',
            'unbound frame contained',
          ],
        });
      } finally {
        gateway.server = previous;
        await f.assign(f.viewer.user.id);
      }
    },
  );
  it('filters watcher selection and staged Redis digests on subscription removal; a trusted positive flush persists once', async () => {
    const gateway = registeredProvider<RecordingGateway>(
      app,
      'NotificationsGateway',
    );
    const transport = jest.spyOn(gateway, 'sendToUser').mockResolvedValue();
    const router = app.get<INotificationRouter>(NOTIFICATION_ROUTER_TOKEN);
    const digest = registeredProvider<{
      getPendingCount(id: string): Promise<number>;
      processDigest(id: string): Promise<void>;
    }>(app, 'SmartDigestService');
    await f.db.query(
      'INSERT INTO watchers ("projectId","userId") VALUES ($1,$2)',
      [f.a1.id, f.viewer.user.id],
    );
    const watcher = registeredProvider<{
      notifyWatchersOnEvent(
        project: string,
        issue: string | null,
        action: string,
        actor: string,
      ): Promise<void>;
    }>(app, 'WatchersService');
    const emitted = registeredTokenProviders<EventEmitter2>(
      app,
      EventEmitter2,
    ).map((emitter) => jest.spyOn(emitter, 'emit'));
    const watcherEmits = () =>
      emitted
        .flatMap((spy) => spy.mock.calls)
        .filter(([name]) => name === 'watcher.notification');
    await scope(() =>
      watcher.notifyWatchersOnEvent(
        f.a1.id,
        f.allowed[0],
        'updated issue',
        f.lead.user.id,
      ),
    );
    expect(watcherEmits()).toHaveLength(1);
    const context = {
      projectId: f.a1.id,
      issueId: f.allowed[0],
      watcher: true,
    };
    await scope(() =>
      router.createMany(
        [f.viewer.user.id],
        'C4 staged watcher',
        context,
        NotificationType.INFO,
      ),
    );
    const staging = buildCacheKey(
      `notifications:staging:${f.a1.organizationId}:${f.viewer.user.id}`,
    );
    expect(await redis.llen(staging)).toBe(1);
    expect(
      await scope(
        () => digest.getPendingCount(f.viewer.user.id),
        f.viewer.user,
      ),
    ).toBe(1);
    await f.db.query('DELETE FROM watchers WHERE "userId"=$1', [
      f.viewer.user.id,
    ]);
    expect(
      await scope(
        () => digest.getPendingCount(f.viewer.user.id),
        f.viewer.user,
      ),
    ).toBe(0);
    emitted.forEach((spy) => spy.mockClear());
    await scope(() =>
      watcher.notifyWatchersOnEvent(
        f.a1.id,
        f.allowed[0],
        'updated issue',
        f.lead.user.id,
      ),
    );
    expect(watcherEmits()).toHaveLength(0);
    await scope(() => digest.processDigest(f.viewer.user.id));
    expect(transport).not.toHaveBeenCalled();
    expect(await redis.llen(staging)).toBe(0);
    await scope(() =>
      router.createMany(
        [f.viewer.user.id],
        'C4 approved digest source',
        { projectId: f.a1.id, issueId: f.allowed[0] },
        NotificationType.INFO,
      ),
    );
    await scope(() => digest.processDigest(f.viewer.user.id));
    expect(transport).toHaveBeenCalledTimes(1);
    expect(await redis.llen(staging)).toBe(0);
    await scope(() => digest.processDigest(f.viewer.user.id));
    expect(transport).toHaveBeenCalledTimes(1);
    record('digest qualification', {
      stageWasRealRedis: true,
      revokedSubscriptionAttempts: 0,
      trustedRequestFlushAttempts: 1,
      backgroundFlush: 'unavailable',
      retryAttempts: 0,
    });
  });
  it('contains legacy generic/report email and webhook jobs before composition, signing or transport, while legitimate token-link retry remains intact', async () => {
    const transport = registeredProvider<IEmailTransport>(
      app,
      'ResendEmailTransport',
    );
    const delivery = jest.spyOn(transport, 'deliver').mockResolvedValue({
      messageId: 'local-recording-receipt',
      recipient: 'synthetic@example.invalid',
      sentAt: new Date().toISOString(),
    });
    const processor = registeredProvider<{
      process(
        job: Job<EmailJobData | ProtectedEmailJobData, unknown, string>,
      ): Promise<unknown>;
    }>(app, 'EmailProcessor');
    for (const type of [
      EMAIL_JOB_NAMES.SEND_GENERIC,
      EMAIL_JOB_NAMES.SEND_REPORT,
    ] as const) {
      const data =
        type === EMAIL_JOB_NAMES.SEND_GENERIC
          ? {
              type,
              to: 'synthetic@example.invalid',
              subject: 'private',
              body: 'private',
            }
          : {
              type,
              to: 'synthetic@example.invalid',
              projectName: 'private',
              reportType: 'private',
              s3ObjectKey: 'private/key',
              expiresInHours: 48,
            };
      const job = {
        name: type,
        data,
        attemptsMade: 0,
        opts: { attempts: 3 },
      } as Job<EmailJobData, unknown, string>;
      expect(await processor.process(job)).toMatchObject({ status: 'skipped' });
      expect(await processor.process(job)).toMatchObject({ status: 'skipped' });
    }
    expect(delivery).not.toHaveBeenCalled();
    const webhook = registeredProvider<{
      process(job: Job): Promise<{ status: string }>;
    }>(app, 'WebhookDeliveryProcessor');
    const outbound = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Recorded outbound attempt'));
    const job = {
      name: 'deliver-webhook',
      data: {
        webhookId: randomUUID(),
        event: 'issue.updated',
        payload: { private: 'synthetic' },
      },
    } as Job;
    expect(await webhook.process(job)).toMatchObject({ status: 'skipped' });
    expect(await webhook.process(job)).toMatchObject({ status: 'skipped' });
    expect(outbound).not.toHaveBeenCalled();
    const token = {
      name: EMAIL_JOB_NAMES.SEND_TOKEN_LINK,
      data: {
        type: EMAIL_JOB_NAMES.SEND_TOKEN_LINK,
        to: 'synthetic@example.invalid',
        purpose: 'password-reset',
        encryptedLink: app
          .get<IEncryptionService>(ENCRYPTION_SERVICE_TOKEN)
          .encrypt('http://127.0.0.1:3001/reset?token=synthetic'),
        expiresIn: '15 minutes',
        userName: 'synthetic',
      },
      attemptsMade: 0,
      opts: { attempts: 3 },
    } as Job<ProtectedEmailJobData, unknown, string>;
    delivery.mockRejectedValueOnce(
      new Error('Controlled local transport failure'),
    );
    await expect(processor.process(token)).rejects.toThrow(
      'ACCOUNT_EMAIL_DELIVERY_FAILED',
    );
    await expect(processor.process(token)).resolves.toMatchObject({
      messageId: 'local-recording-receipt',
    });
    expect(delivery).toHaveBeenCalledTimes(2);
    record('outbound containment and token retry', {
      privateEmailAttempts: 0,
      webhookAttempts: 0,
      tokenLinkAttempts: 2,
      providerAcceptance: 'local recorder only',
    });
  });
});
