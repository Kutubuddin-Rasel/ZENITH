import {
  startFileScanner,
  syntheticFilePolicy,
} from '../harness/file-content-fixture';
import { randomUUID } from 'node:crypto';
import {
  IStoragePort,
  FILE_STORAGE_PROVIDER,
  IAttachmentRepository,
  ATTACHMENT_REPOSITORY_TOKEN,
} from '../../src/attachments';
import { Attachment } from '../../src/attachments/entities/attachment.entity';
import {
  NOTIFICATION_ROUTER_TOKEN,
  INotificationRouter,
  NotificationType,
} from '../../src/notifications';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { App } from 'supertest/types';
import Redis from 'ioredis';
import { existsSync, writeFileSync, mkdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { createApplication, withTenantScope } from '../harness/application';
import { closeSetupDatabase } from '../harness/setup-database';
import {
  sensitiveFixture,
  registeredProvider,
  registeredTokenProviders,
  barrier,
} from '../harness/sensitive-visibility.fixture';
import { CACHE_CLIENT_TOKEN } from '../../src/cache/constants/cache.tokens';
import { buildCacheKey } from '../../src/cache/utils/cache-key.util';
import { IssueRepository } from '../../src/database/repositories/issue.repository';
import { SearchResult } from '../../src/search/search.service';
import { EmbeddingsService } from '../../src/ai/services/embeddings.service';

describe('C4 registered HTTP release boundaries', () => {
  let scanner: Awaited<ReturnType<typeof startFileScanner>>;
  let app: NestExpressApplication,
    f: Awaited<ReturnType<typeof sensitiveFixture>>;
  const evidence: Array<{ path: string; status: number; body: unknown }> = [];
  const get = async (path: string, token = f.tokens.lead) => {
    const response = await request(app.getHttpServer() as App)
      .get(path)
      .set('Authorization', `Bearer ${token}`);
    evidence.push({
      path,
      status: response.status,
      body: response.body as unknown,
    });
    return response;
  };
  beforeAll(async () => {
    scanner = await startFileScanner();
    app = await createApplication({
      fileContentPolicy: syntheticFilePolicy,
      fileScanner: scanner.config,
    });
    f = await sensitiveFixture(app);
  }, 70000);
  afterAll(async () => {
    jest.restoreAllMocks();
    await closeSetupDatabase(app);
    await app?.close();
    await scanner?.close();
    const dir = process.env.ZENITH_EVIDENCE_DIR;
    if (dir) {
      const p = join(
        dir,
        `SENSITIVE_HTTP_${process.env.CACHE_KEY_PREFIX?.replace(/\W/g, '_')}.json`,
      );
      if (existsSync(p)) throw new Error('Evidence overwrite refused');
      writeFileSync(p, JSON.stringify(evidence, null, 2));
    }
  });
  afterEach(() => jest.restoreAllMocks());
  const boardPath = (index = 0) =>
    `/projects/${[f.a1, f.a2, f.b1][index].id}/boards/${f.boards[index]}/slim`;

  it('delivers nonempty cold/warm board JSON through global guards and takes the real warmed projection', async () => {
    const redis = app.get<Redis>(CACHE_CLIENT_TOKEN),
      key = buildCacheKey(
        `${f.a1.organizationId}:${f.a1.id}:board:${f.boards[0]}:slim`,
        { namespace: 'boards' },
      );
    await redis.del(key);
    const cold = await get(boardPath());
    expect(cold.status).toBe(200);
    expect(JSON.stringify(cold.body)).toContain(f.allowed[0]);
    expect(JSON.stringify(cold.body)).not.toContain(f.issues[1].id);
    expect(await redis.get(key)).not.toBeNull();
    const cards = registeredTokenProviders<IssueRepository>(
      app,
      IssueRepository,
    ).map((repository) => jest.spyOn(repository, 'findKanbanCards'));
    const warm = await get(boardPath());
    expect(warm.status).toBe(200);
    expect((warm.body as { data: unknown }).data).toEqual(
      (cold.body as { data: unknown }).data,
    );
    expect(cards.reduce((n, spy) => n + spy.mock.calls.length, 0)).toBe(0);
  });
  it.each([1, 2])(
    'denies wrong-project board, report and forecast HTTP requests %s without protected IDs or counts',
    async (index) => {
      const project = [f.a1, f.a2, f.b1][index];
      for (const path of [
        boardPath(index),
        `/projects/${project.id}/reports/issue-breakdown`,
        `/resource-analytics/forecast/${project.id}`,
      ]) {
        const response = await get(path);
        expect(response.status).toBe(403);
        expect(JSON.stringify(response.body)).not.toContain(f.issues[index].id);
        expect(JSON.stringify(response.body)).not.toContain('totalIssues');
      }
    },
  );
  it('denies a warmed HTTP board after removal and permission downgrade', async () => {
    expect((await get(boardPath(), f.tokens.viewer)).status).toBe(200);
    await f.remove(f.viewer.user.id);
    try {
      expect((await get(boardPath(), f.tokens.viewer)).status).toBe(403);
    } finally {
      await f.assign(f.viewer.user.id);
    }
    await f.assign(f.viewer.user.id, f.lower.id);
    try {
      expect((await get(boardPath(), f.tokens.viewer)).status).toBe(403);
    } finally {
      await f.assign(f.viewer.user.id);
    }
  });
  it('returns only visible SQL search rows, counts and pages through the actual route', async () => {
    const response = await get('/search?q=Cfourneedle&page=1&limit=2');
    expect(response.status).toBe(200);
    const body = response.body as SearchResult & { data?: SearchResult },
      result = body.data ?? body;
    expect(result.issues.meta.total).toBe(3);
    expect(result.issues.data).toHaveLength(2);
    expect(JSON.stringify(response.body)).not.toContain(f.issues[1].id);
    expect(JSON.stringify(response.body)).not.toContain(f.archived);
    await f.remove(f.viewer.user.id);
    try {
      const revoked = await get('/search?q=Cfourneedle', f.tokens.viewer);
      expect(revoked.status).toBe(200);
      const payload = revoked.body as SearchResult & { data?: SearchResult };
      expect((payload.data ?? payload).issues.meta.total).toBe(0);
    } finally {
      await f.assign(f.viewer.user.id);
    }
  });
  it('provides an authorized report stream and denies wrong-project/cached export before private bytes or download headers', async () => {
    const positive = await get(
      `/projects/${f.a1.id}/reports/issue-breakdown/export?format=csv`,
    );
    expect(positive.status).toBe(200);
    expect(positive.text).toContain('Total Issues');
    const denied = await get(
      `/projects/${f.a2.id}/reports/issue-breakdown/export?format=csv`,
    );
    expect(denied.status).toBe(403);
    expect(denied.headers['content-disposition']).toBeUndefined();
    expect(denied.text).not.toContain('Total Issues');
    await f.remove(f.lead.user.id);
    try {
      const stale = await get(
        `/projects/${f.a1.id}/reports/issue-breakdown/export?format=csv`,
      );
      expect(stale.status).toBe(403);
      expect(stale.text).not.toContain('Total Issues');
    } finally {
      await f.assign(f.lead.user.id);
    }
  });
  it('allows granted project forecast while registered personnel/team/date routes stay contained', async () => {
    const positive = await get(`/resource-analytics/forecast/${f.a1.id}`);
    expect(positive.status).toBe(200);
    expect(JSON.stringify(positive.body)).toContain('synthetic');
    for (const path of [
      `/capacity-planning/user/${f.other.user.id}?startDate=2000-01-01&endDate=2100-01-01`,
      `/capacity-planning/team/${f.a2.id}?startDate=2000-01-01&endDate=2100-01-01`,
    ]) {
      const denied = await get(path);
      expect(denied.status).toBe(403);
      expect(JSON.stringify(denied.body)).not.toContain('allocatedHours');
    }
  });
  it.each([0, 1, 2])(
    'keeps RAG unavailable under unresolved D14 for actual project %s with zero embeddings',
    async (index) => {
      const embed = jest
        .spyOn(app.get<EmbeddingsService>(EmbeddingsService), 'create')
        .mockResolvedValue([0.1]);
      const response = await get(
        `/projects/${[f.a1, f.a2, f.b1][index].id}/rag/search?q=private`,
      );
      expect(response.status).toBe(501);
      expect(JSON.stringify(response.body)).toContain('AI_UNAVAILABLE');
      expect(embed).not.toHaveBeenCalled();
      expect(JSON.stringify(response.body)).not.toContain('C4 private segment');
    },
  );
  it('filters persisted protected notifications and feed metadata after current recipient removal', async () => {
    const transport = jest
      .spyOn(
        registeredProvider<{
          sendToUser(userId: string, payload: unknown): Promise<void>;
        }>(app, 'NotificationsGateway'),
        'sendToUser',
      )
      .mockResolvedValue();
    await withTenantScope(app, f.lead.user, () =>
      app
        .get<INotificationRouter>(NOTIFICATION_ROUTER_TOKEN)
        .createMany(
          [f.viewer.user.id],
          'C4 private HTTP notice',
          { projectId: f.a1.id, issueId: f.allowed[0] },
          NotificationType.WARNING,
        ),
    );
    expect(transport).toHaveBeenCalledTimes(1);
    const positive = await get('/notifications/feed?limit=1', f.tokens.viewer);
    expect(positive.status).toBe(200);
    expect(JSON.stringify(positive.body)).toContain('C4 private HTTP notice');
    await f.remove(f.viewer.user.id);
    try {
      const revoked = await get('/notifications/feed?limit=1', f.tokens.viewer);
      expect(revoked.status).toBe(200);
      expect(JSON.stringify(revoked.body)).not.toContain(
        'C4 private HTTP notice',
      );
      expect(JSON.stringify(revoked.body)).toContain('"nextCursor":null');
    } finally {
      await f.assign(f.viewer.user.id);
    }
  });
  it('streams an authorized local attachment without signing and denies late metadata release after committed removal', async () => {
    const filename = `c4-owned-${randomUUID()}.txt`,
      content = 'C4 synthetic protected attachment bytes';
    const uploads = join(process.cwd(), 'uploads'),
      path = join(uploads, filename);
    mkdirSync(uploads, { recursive: true });
    writeFileSync(path, content);
    const repository = f.db.getRepository(Attachment);
    const attachment = await repository.save({
      projectId: f.a1.id,
      uploaderId: f.lead.user.id,
      filename,
      filepath: path,
      originalName: 'owned.txt',
      mimeType: 'text/plain',
    });
    const storage = app.get<IStoragePort>(FILE_STORAGE_PROVIDER),
      signing = jest.spyOn(storage, 'getDownloadUrl');
    const url = `/projects/${f.a1.id}/attachments/${attachment.id}/download`;
    try {
      const anonymous = await request(app.getHttpServer() as App).get(
        `/uploads/${filename}`,
      );
      expect(anonymous.status).toBe(404);
      expect(anonymous.text).not.toContain(content);
      evidence.push({
        path: `/uploads/${filename}`,
        status: anonymous.status,
        body: anonymous.body as unknown,
      });
      const positive = await get(url, f.tokens.viewer);
      expect(positive.status).toBe(200);
      expect(positive.text).toBe(content);
      expect(scanner.scans).toContainEqual(Buffer.from(content));
      expect(positive.headers['cache-control']).toBe('private, no-store');
      expect(signing).not.toHaveBeenCalled();
      const privateRequest = await get(url, f.tokens.other);
      expect(privateRequest.status).toBe(403);
      expect(privateRequest.text).not.toContain(content);
      expect(privateRequest.headers['content-disposition']).toBeUndefined();
      const repo = app.get<IAttachmentRepository>(ATTACHMENT_REPOSITORY_TOKEN),
        original = repo.findOneByTarget.bind(
          repo,
        ) as IAttachmentRepository['findOneByTarget'];
      const gate = barrier();
      const preparing = jest
        .spyOn(repo, 'findOneByTarget')
        .mockImplementation(async (...args) => {
          const value = await original(...args);
          await gate.pause();
          return value;
        });
      const pending = get(url, f.tokens.viewer);
      try {
        await gate.entered;
        await f.remove(f.viewer.user.id);
        gate.release();
        const denied = await pending;
        expect(denied.status).toBe(403);
        expect(denied.text).not.toContain(content);
        expect(denied.headers['content-disposition']).toBeUndefined();
        expect(signing).not.toHaveBeenCalled();
      } finally {
        gate.release();
        preparing.mockRestore();
        await f.assign(f.viewer.user.id);
      }
    } finally {
      unlinkSync(path);
      await repository.delete(attachment.id);
    }
  });
});
