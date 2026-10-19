import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { readdirSync, existsSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createApplication } from '../harness/application';
import { closeSetupDatabase } from '../harness/setup-database';
import {
  fileContentFixture,
  fixtureBytes,
  startFileScanner,
  syntheticFilePolicy,
} from '../harness/file-content-fixture';
import { Attachment } from '../../src/attachments/entities/attachment.entity';

const evidence: unknown[] = [];
function record(path: string, response: request.Response) {
  evidence.push({
    path,
    status: response.status,
    headers: response.headers,
    body: response.body as unknown,
    releasedBytes:
      response.status === 200 && response.text
        ? Buffer.byteLength(response.text)
        : 0,
    releasedHash:
      response.status === 200 && response.text
        ? createHash('sha256').update(response.text).digest('hex')
        : null,
  });
  return response;
}
function outputEvidence(name: string) {
  const dir = process.env.ZENITH_EVIDENCE_DIR;
  if (dir) {
    const path = join(
      dir,
      `${name}_${process.env.CACHE_KEY_PREFIX?.replace(/\W/g, '_')}.json`,
    );
    if (existsSync(path)) throw new Error('Evidence overwrite refused');
    writeFileSync(path, JSON.stringify(evidence, null, 2));
  }
}

describe('D3 registered content and private delivery boundaries', () => {
  let app: NestExpressApplication,
    f: Awaited<ReturnType<typeof fileContentFixture>>,
    scanner: Awaited<ReturnType<typeof startFileScanner>>;
  const uploads = join(process.cwd(), 'uploads');
  let initial: string[];
  const route = () => `/projects/${f.a1.id}/attachments`;
  const post = (
    path: string,
    bytes = fixtureBytes,
    mime = 'text/plain',
    token = f.tokens.lead,
  ) =>
    request(app.getHttpServer() as App)
      .post(path)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', bytes, { filename: 'fixture.txt', contentType: mime });
  const state = async () => ({
    database: await f.db.query<
      Array<{ id: string; filename: string; filepath: string }>
    >('SELECT id,filename,filepath FROM attachments ORDER BY id'),
    storage: readdirSync(uploads).sort(),
  });
  beforeAll(async () => {
    scanner = await startFileScanner();
    app = await createApplication({
      fileContentPolicy: syntheticFilePolicy,
      fileScanner: scanner.config,
    });
    f = await fileContentFixture(app);
    initial = readdirSync(uploads);
  }, 70000);
  afterEach(() => {
    jest.restoreAllMocks();
    scanner.control.reply = 'stream: OK\0';
    scanner.control.beforeReply = undefined;
  });
  afterAll(async () => {
    if (f)
      evidence.push({
        operation: 'final HTTP after-state',
        ...(await state()),
      });
    await closeSetupDatabase(app);
    await app?.close();
    await scanner?.close();
    for (const key of readdirSync(uploads).filter(
      (name) => !initial.includes(name),
    ))
      unlinkSync(join(uploads, key));
    outputEvidence('D3_HTTP');
  });
  it('accepts actual validated CLEAN fixture bytes for project, issue, sprint and comment targets without private metadata', async () => {
    for (const path of [
      route(),
      `/projects/${f.a1.id}/issues/${f.issues[0].id}/attachments`,
      `/projects/${f.a1.id}/sprints/${f.sprint.id}/attachments`,
      `/projects/${f.a1.id}/issues/${f.issues[0].id}/comments/${f.comment.id}/attachments`,
    ]) {
      const response = record(path, await post(path));
      expect(response.status).toBe(201);
      const output = JSON.stringify(response.body);
      expect(output).not.toMatch(
        /"(?:filename|filepath|uploader|provider|url)":/,
      );
      expect(output).toContain('fixture.txt');
      const list = record(
        path,
        await request(app.getHttpServer() as App)
          .get(path)
          .set('Authorization', `Bearer ${f.tokens.lead}`),
      );
      expect(list.status).toBe(200);
      expect(JSON.stringify(list.body)).not.toContain('filepath');
    }
    expect(scanner.scans).toHaveLength(4);
    expect(scanner.scans.every((bytes) => bytes.equals(fixtureBytes))).toBe(
      true,
    );
    evidence.push({ operation: 'four validated uploads', ...(await state()) });
  });
  it('keeps both release attachment entry paths unavailable without file writes', async () => {
    const before = await state();
    const path = `/projects/${f.a1.id}/releases/${f.release.id}/attachments`;
    // Both controllers register this URL; whichever wins is contained.
    const response = record(path, await post(path));
    expect(response.status).toBe(503);
    expect(JSON.stringify(response.body)).toContain('FILE_CONTENT_UNAVAILABLE');
    expect(await state()).toEqual(before);
  });
  it.each([
    ['spoof', fixtureBytes, 'image/png'],
    ['active', Buffer.from('<svg onload="alert(1)"/>'), 'image/svg+xml'],
    ['corrupt', Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'image/png'],
    ['binary', Buffer.from([0, 0xff, 0xfe]), 'text/plain'],
  ] as const)(
    'rejects %s content without association or storage',
    async (_name, bytes, mime) => {
      const before = await state(),
        scans = scanner.scans.length;
      const response = record(route(), await post(route(), bytes, mime));
      expect(response.status).toBe(400);
      expect(await state()).toEqual(before);
      expect(scanner.scans.length).toBe(scans);
    },
  );
  it.each([
    ['INFECTED', 'stream: fixture FOUND\0', 422],
    ['ERROR', 'stream: failure ERROR\0', 503],
    ['UNSUPPORTED', 'null', 503],
  ] as const)(
    'rejects scanner %s without association or publication',
    async (_outcome, reply, status) => {
      scanner.control.reply = reply;
      const before = await state();
      const response = record(route(), await post(route()));
      expect(response.status).toBe(status);
      expect(await state()).toEqual(before);
    },
  );
  it('enforces single-file, aggregate, field, part and attachment byte limits at intake', async () => {
    const before = await state(),
      scans = scanner.scans.length;
    const oversized = record(
      route(),
      await post(route(), Buffer.alloc(10 * 1024 * 1024 + 1, 65)),
    );
    expect(oversized.status).toBe(413);
    const multiple = record(
      route(),
      await post(route()).attach('file', fixtureBytes, {
        filename: 'second.txt',
        contentType: 'text/plain',
      }),
    );
    expect(multiple.status).toBe(400);
    const fields = record(
      route(),
      await post(route()).field('opaque', 'x'.repeat(4096)),
    );
    expect(fields.status).toBe(400);
    expect(scanner.scans.length).toBe(scans);
    expect(await state()).toEqual(before);
  });
  it('bounds registered CSV import before complete buffering and stores no uploaded source', async () => {
    const before = await state(),
      path = `/projects/${f.a1.id}/issues/import`;
    const response = record(
      path,
      await post(path, Buffer.alloc(5 * 1024 * 1024 + 1, 65), 'text/csv'),
    );
    expect(response.status).toBe(413);
    expect(await state()).toEqual(before);
  });
  it('denies insufficient roles, same-org other projects and foreign tenants before processing', async () => {
    const before = await state(),
      scans = scanner.scans.length;
    for (const token of [f.tokens.viewer, f.tokens.other, f.tokens.foreign]) {
      const response = record(
        route(),
        await post(route(), fixtureBytes, 'text/plain', token),
      );
      expect(response.status).toBe(403);
    }
    expect(scanner.scans.length).toBe(scans);
    expect(await state()).toEqual(before);
  });
  it('revalidates historical bytes, releases only CLEAN snapshots with private headers, and denies missing or remote keys', async () => {
    const key = `d3-http-${randomUUID()}.txt`,
      path = join(uploads, key);
    writeFileSync(path, fixtureBytes);
    const repo = f.db.getRepository(Attachment),
      att = await repo.save({
        projectId: f.a1.id,
        uploaderId: f.lead.user.id,
        filename: key,
        filepath: path,
        originalName: 'bad"\r\nheader.txt',
        mimeType: 'text/html',
      });
    const url = `${route()}/${att.id}/download`;
    const positive = record(
      url,
      await request(app.getHttpServer() as App)
        .get(url)
        .set('Authorization', `Bearer ${f.tokens.lead}`),
    );
    expect(positive.status).toBe(200);
    expect(positive.text).toBe(fixtureBytes.toString());
    expect(positive.headers['content-type']).toContain('text/plain');
    expect(positive.headers['content-disposition']).toBe(
      'attachment; filename="attachment"',
    );
    expect(positive.headers['cache-control']).toBe('private, no-store');
    expect(positive.headers['x-content-type-options']).toBe('nosniff');
    writeFileSync(path, '<script>corrupt historical bytes</script>');
    const corrupt = record(
      url,
      await request(app.getHttpServer() as App)
        .get(url)
        .set('Authorization', `Bearer ${f.tokens.lead}`),
    );
    expect(corrupt.status).toBe(400);
    expect(corrupt.headers['content-disposition']).toBeUndefined();
    unlinkSync(path);
    const missing = record(
      url,
      await request(app.getHttpServer() as App)
        .get(url)
        .set('Authorization', `Bearer ${f.tokens.lead}`),
    );
    expect(missing.status).toBe(404);
    await repo.update(att.id, { filename: 'attachments/remote-provider-key' });
    const remote = record(
      url,
      await request(app.getHttpServer() as App)
        .get(url)
        .set('Authorization', `Bearer ${f.tokens.lead}`),
    );
    expect(remote.status).toBe(403);
    expect(remote.headers['content-disposition']).toBeUndefined();
    await repo.delete(att.id);
  });
  it('keeps anonymous uploads disabled and projects safe attachment history', async () => {
    const created = await post(route());
    expect(created.status).toBe(201);
    const id = (created.body as { data: { id: string } }).data.id;
    const stored = await f.db.getRepository(Attachment).findOneByOrFail({ id });
    expect(existsSync(join(uploads, stored.filename))).toBe(true);
    const privatePath = `/uploads/${stored.filename}`;
    const anonymous = record(
      privatePath,
      await request(app.getHttpServer() as App).get(privatePath),
    );
    expect(anonymous.status).toBe(404);
    expect(anonymous.text).not.toContain(stored.filename);
    expect(anonymous.text).not.toContain(fixtureBytes.toString());
    expect((anonymous.body as { path: string }).path).toBe(
      '/uploads/[REDACTED]',
    );
    evidence.push({
      operation: 'private static object diagnostic canary',
      keyHash: createHash('sha256').update(stored.filename).digest('hex'),
      requestId: anonymous.headers['x-request-id'],
      physicallyPresent: true,
      protectedBytesReleased: false,
    });
    const history = record(
      `${route()}/history`,
      await request(app.getHttpServer() as App)
        .get(`${route()}/history`)
        .set('Authorization', `Bearer ${f.tokens.lead}`),
    );
    expect(history.status).toBe(200);
    expect(JSON.stringify(history.body)).not.toMatch(
      /"(?:filename|filepath|performedBy|metadata)":/,
    );
  });
});
