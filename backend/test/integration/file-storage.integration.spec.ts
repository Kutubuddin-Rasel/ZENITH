import { ReleaseAttachment } from '../../src/releases/entities/release-attachment.entity';
import { Logger } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { randomUUID, createHash } from 'node:crypto';
import {
  readdirSync,
  writeFileSync,
  unlinkSync,
  existsSync,
  readFileSync,
} from 'node:fs';
import { join } from 'node:path';
import * as request from 'supertest';
import { App } from 'supertest/types';
import {
  S3Client,
  GetObjectCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { createApplication, withTenantScope } from '../harness/application';
import { closeSetupDatabase } from '../harness/setup-database';
import {
  configureOwnedS3Fixture,
  fileContentFixture,
  startFileScanner,
  syntheticFilePolicy,
  fixtureBytes,
} from '../harness/file-content-fixture';
import {
  registeredTokenProviders,
  registeredProvider,
} from '../harness/sensitive-visibility.fixture';
import { barrier } from '../harness/sensitive-visibility.fixture';
import {
  ATTACHMENT_COMMAND_TOKEN,
  ATTACHMENT_QUERY_TOKEN,
  ATTACHMENT_REPOSITORY_TOKEN,
  FILE_STORAGE_PROVIDER,
  IAttachmentCommand,
  IAttachmentQuery,
  IAttachmentRepository,
  IStoragePort,
  AttachmentContext,
} from '../../src/attachments';
import { RELEASE_COMMAND_TOKEN, IReleaseCommand } from '../../src/releases';
import { AuthorizationTargetReader } from '../../src/core/auth/authorization/authorization-target';
import { Attachment } from '../../src/attachments/entities/attachment.entity';
import { S3StorageProvider } from '../../src/attachments/storage/providers/s3-storage.provider';

const evidence: unknown[] = [];
const hash = (value: string | Buffer) =>
  createHash('sha256').update(value).digest('hex');
function emitEvidence(name: string) {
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

describe('D3 real application publication, storage and revocation overlaps', () => {
  let app: NestExpressApplication,
    f: Awaited<ReturnType<typeof fileContentFixture>>,
    scanner: Awaited<ReturnType<typeof startFileScanner>>,
    command: IAttachmentCommand,
    storage: IStoragePort;
  const uploads = join(process.cwd(), 'uploads');
  let initial: string[];
  const ctx = (): AttachmentContext => ({
    target: 'project',
    projectId: f.a1.id,
    userId: f.lead.user.id,
  });
  const create = (signal?: AbortSignal, buffer = Buffer.from(fixtureBytes)) =>
    withTenantScope(app, f.lead.user, () =>
      command.createForTarget(ctx(), {
        buffer,
        originalName: 'fixture.txt',
        mimeType: 'text/plain',
        signal,
      }),
    );
  const state = async () => ({
    database: (await f.db.query(
      'SELECT id,filename FROM attachments ORDER BY id',
    )) as unknown,
    history: (await f.db.query(
      'SELECT id,action FROM attachment_history ORDER BY id',
    )) as unknown,
    storage: readdirSync(uploads).sort(),
  });
  const get = (id: string) =>
    request(app.getHttpServer() as App)
      .get(`/projects/${f.a1.id}/attachments/${id}/download`)
      .set('Authorization', `Bearer ${f.tokens.lead}`);
  beforeAll(async () => {
    scanner = await startFileScanner();
    app = await createApplication({
      fileContentPolicy: syntheticFilePolicy,
      fileScanner: scanner.config,
    });
    f = await fileContentFixture(app);
    command = app.get<IAttachmentCommand>(ATTACHMENT_COMMAND_TOKEN);
    storage = app.get<IStoragePort>(FILE_STORAGE_PROVIDER);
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
        operation: 'final application after-state',
        ...(await state()),
      });
    await closeSetupDatabase(app);
    await app?.close();
    await scanner?.close();
    for (const name of readdirSync(uploads).filter((n) => !initial.includes(n)))
      unlinkSync(join(uploads, name));
    emitEvidence('D3_INT');
  });
  it('cannot bypass content policy with direct command calls or forged paths, keys and scan results', async () => {
    const before = await state();
    await expect(
      withTenantScope(app, f.lead.user, () =>
        command.createForTarget(
          ctx(),
          Object.assign(
            { buffer: Buffer.from('<svg/>'), mimeType: 'text/plain' },
            {
              filename: '../foreign',
              filepath: '/private/foreign',
              scanResult: 'CLEAN',
            },
          ),
        ),
      ),
    ).rejects.toThrow();
    expect(await state()).toEqual(before);
    const valid = await withTenantScope(app, f.lead.user, () =>
      command.createForTarget(
        ctx(),
        Object.assign(
          { buffer: fixtureBytes, mimeType: 'text/plain' },
          {
            filename: '../foreign',
            filepath: '/private/foreign',
            scanResult: 'CLEAN',
          },
        ),
      ),
    );
    expect(valid.filename).toMatch(/^[a-f0-9-]{36}$/);
    expect(readFileSync(join(uploads, valid.filename))).toEqual(fixtureBytes);
    expect(valid.filepath).toBe(valid.filename);
  });
  it('contains both direct release write commands without staging or association', async () => {
    const before = await state();
    const releaseCommand = app.get<IReleaseCommand>(RELEASE_COMMAND_TOKEN);
    await expect(
      withTenantScope(app, f.lead.user, () =>
        command.createForTarget(
          { ...ctx(), target: 'release', parentId: f.release.id },
          { buffer: fixtureBytes },
        ),
      ),
    ).rejects.toThrow('FILE_CONTENT_UNAVAILABLE');
    await expect(
      withTenantScope(app, f.lead.user, () =>
        releaseCommand.addAttachment(f.a1.id, f.release.id, f.lead.user.id, {
          filename: 'forged.zip',
          filepath: '/forged',
        }),
      ),
    ).rejects.toThrow('FILE_CONTENT_UNAVAILABLE');
    expect(await state()).toEqual(before);
  });
  it('binds project writes and reads to the authorized project despite a supplied parent alias', async () => {
    const supplied = { ...ctx(), parentId: f.a2.id };
    const saved = await withTenantScope(app, f.lead.user, () =>
      command.createForTarget(supplied, {
        buffer: Buffer.from('D3 fixture: project alias canary'),
        mimeType: 'text/plain',
      }),
    );
    const persisted: { projectId: string }[] = await f.db.query(
      'SELECT "projectId" FROM attachments WHERE id=$1',
      [saved.id],
    );
    expect(saved.projectId).toBe(f.a1.id);
    expect(persisted).toEqual([{ projectId: f.a1.id }]);
    const query = app.get<IAttachmentQuery>(ATTACHMENT_QUERY_TOKEN);
    const rows = await withTenantScope(app, f.lead.user, () =>
      query.listForTarget(supplied),
    );
    expect(rows.some((row) => row.id === saved.id)).toBe(true);
    expect(rows.every((row) => row.projectId === f.a1.id)).toBe(true);
    const download = await withTenantScope(app, f.lead.user, () =>
      query.findForDownload(supplied, saved.id),
    );
    expect(download.projectId).toBe(f.a1.id);
    evidence.push({
      operation: 'project parent alias contained',
      persistedAuthorizedProject: true,
      foreignProjectReturned: false,
      metadataRows: rows.length,
    });
  });
  it('captures direct-call authority before caller mutation during scanning', async () => {
    const supplied = { ...ctx() },
      gate = barrier(),
      file = { buffer: Buffer.from(fixtureBytes) };
    scanner.control.beforeReply = gate.pause;
    const pending = withTenantScope(app, f.lead.user, () =>
      command.createForTarget(supplied, file),
    );
    await gate.entered;
    supplied.projectId = f.a2.id;
    Object.assign(supplied, { parentId: f.a2.id });
    gate.release();
    const saved = await pending;
    expect(saved.projectId).toBe(f.a1.id);
    const persisted: { projectId: string }[] = await f.db.query(
      'SELECT "projectId" FROM attachments WHERE id=$1',
      [saved.id],
    );
    expect(persisted).toEqual([{ projectId: f.a1.id }]);
    evidence.push({
      operation: 'caller context mutation during scan contained',
      persistedAuthorizedProject: true,
    });
  });
  it('binds the stored upload to captured bytes despite caller replacement during scanning', async () => {
    const gate = barrier(),
      input = Buffer.from(fixtureBytes);
    scanner.control.beforeReply = gate.pause;
    const pending = create(undefined, input);
    await gate.entered;
    input.fill(0);
    gate.release();
    const result = await pending;
    expect(readFileSync(join(uploads, result.filename))).toEqual(fixtureBytes);
    expect(scanner.scans.at(-1)).toEqual(fixtureBytes);
    evidence.push({
      operation: 'upload replacement after capture',
      inputMutated: true,
      storedHash: hash(readFileSync(join(uploads, result.filename))),
      scanHash: hash(scanner.scans.at(-1)!),
    });
  });
  it('denies revoked publication after scanning and compensates the private object', async () => {
    const before = await state(),
      gate = barrier();
    scanner.control.beforeReply = gate.pause;
    const pending = create();
    const rejection = expect(pending).rejects.toThrow();
    await gate.entered;
    await f.remove(f.lead.user.id);
    gate.release();
    try {
      await rejection;
      expect(await state()).toEqual(before);
      evidence.push({
        operation: 'revocation before association',
        ordering: [
          'authorized',
          'captured',
          'scanner barrier',
          'membership removal committed',
          'CLEAN',
          'late authority denied',
          'private bytes reclaimed',
        ],
        ...(await state()),
      });
    } finally {
      gate.release();
      await f.assign(f.lead.user.id, f.writer.id);
    }
  });
  it('cancels an attempt and ignores delayed CLEAN without publishing', async () => {
    const before = await state(),
      gate = barrier(),
      abort = new AbortController();
    scanner.control.beforeReply = gate.pause;
    const pending = create(abort.signal);
    const rejection = expect(pending).rejects.toThrow();
    await gate.entered;
    abort.abort();
    await rejection;
    gate.release();
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(await state()).toEqual(before);
    evidence.push({ operation: 'cancelled upload', ...(await state()) });
  });
  it('propagates real HTTP upload cancellation before publication and ignores delayed CLEAN', async () => {
    const before = await state(),
      gate = barrier();
    scanner.control.beforeReply = gate.pause;
    const attempt = request(app.getHttpServer() as App)
      .post(`/projects/${f.a1.id}/attachments`)
      .set('Authorization', `Bearer ${f.tokens.lead}`)
      .attach('file', Buffer.from('D3 fixture: http cancellation canary'), {
        filename: 'cancel.txt',
        contentType: 'text/plain',
      });
    const response = attempt.then(
      (value) => value as unknown,
      (error: unknown) => error,
    );
    await gate.entered;
    attempt.abort();
    const cancelled = await response;
    try {
      for (let n = 0; n < 100 && scanner.connections() > 0; n++)
        await new Promise<void>((resolve) => setTimeout(resolve, 10));
      expect(cancelled).toBeInstanceOf(Error);
      expect(scanner.connections()).toBe(0);
      gate.release();
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(await state()).toEqual(before);
      evidence.push({
        operation: 'actual HTTP upload cancellation',
        receivedResponse: false,
        openScannerConnections: scanner.connections(),
        ...(await state()),
      });
    } finally {
      gate.release();
    }
  });
  it('disposes a cancelled HTTP download without headers, bytes or historical file deletion', async () => {
    const value = await create(),
      before = await state(),
      gate = barrier();
    scanner.control.beforeReply = gate.pause;
    const attempt = get(value.id),
      response = attempt.then(
        (result) => result as unknown,
        (error: unknown) => error,
      );
    await gate.entered;
    attempt.abort();
    const cancelled = await response;
    try {
      for (let n = 0; n < 100 && scanner.connections() > 0; n++)
        await new Promise<void>((resolve) => setTimeout(resolve, 10));
      expect(cancelled).toBeInstanceOf(Error);
      expect(scanner.connections()).toBe(0);
      gate.release();
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(await state()).toEqual(before);
      expect(readFileSync(join(uploads, value.filename))).toEqual(fixtureBytes);
      evidence.push({
        operation: 'actual HTTP download cancellation',
        receivedResponse: false,
        privateBytesRetained: true,
        openScannerConnections: scanner.connections(),
      });
    } finally {
      gate.release();
    }
  });
  it('keeps duplicate attempts independent with distinct exclusive object names', async () => {
    const [a, b] = await Promise.all([create(), create()]);
    expect(a.id).not.toBe(b.id);
    expect(a.filename).not.toBe(b.filename);
    expect(readFileSync(join(uploads, a.filename))).toEqual(fixtureBytes);
    expect(readFileSync(join(uploads, b.filename))).toEqual(fixtureBytes);
  });
  it('rolls metadata and history back and reclaims bytes on association failure', async () => {
    const before = await state(),
      repo = app.get<IAttachmentRepository>(ATTACHMENT_REPOSITORY_TOKEN);
    jest
      .spyOn(repo, 'appendHistory')
      .mockRejectedValueOnce(new Error('D3-DB-FAILURE-CANARY'));
    await expect(create()).rejects.toThrow('D3-DB-FAILURE-CANARY');
    expect(await state()).toEqual(before);
    evidence.push({
      operation: 'controlled association rollback',
      ...(await state()),
    });
  });
  it('records failed rollback cleanup safely and proves inaccessible residual bytes with scoped recovery', async () => {
    const before = await state(),
      repo = app.get<IAttachmentRepository>(ATTACHMENT_REPOSITORY_TOKEN),
      logs = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
    jest
      .spyOn(repo, 'appendHistory')
      .mockRejectedValueOnce(new Error('D3-ROLLBACK-PRIVATE-CANARY'));
    const failing = jest
      .spyOn(storage, 'delete')
      .mockRejectedValueOnce(new Error('D3-CLEANUP-PRIVATE-CANARY'));
    await expect(create()).rejects.toThrow('D3-ROLLBACK-PRIVATE-CANARY');
    const after = await state();
    expect(after.database).toEqual(before.database);
    expect(after.history).toEqual(before.history);
    const residual = after.storage.filter((n) => !before.storage.includes(n));
    expect(residual).toHaveLength(1);
    const diagnostics = JSON.stringify(logs.mock.calls);
    expect(diagnostics).toContain('FILE_RECLAMATION_FAILED');
    expect(diagnostics).not.toContain('D3-CLEANUP-PRIVATE-CANARY');
    expect(diagnostics).not.toContain(residual[0]);
    const anonymous = await request(app.getHttpServer() as App).get(
      `/uploads/${residual[0]}`,
    );
    expect(anonymous.status).toBe(404);
    expect(anonymous.text).not.toContain(fixtureBytes.toString());
    evidence.push({
      operation: 'failed rollback reclamation',
      database: after.database,
      storage: after.storage,
      diagnostics: logs.mock.calls,
      anonymousStatus: anonymous.status,
    });
    failing.mockRestore();
    await storage.delete(residual[0]);
    expect(await state()).toEqual(before);
  });
  it('commits metadata deletion before cleanup and records reclamation failure separately', async () => {
    const value = await create(),
      logs = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined),
      failing = jest
        .spyOn(storage, 'delete')
        .mockRejectedValueOnce(new Error('D3-DELETE-PRIVATE-CANARY'));
    await withTenantScope(app, f.lead.user, () =>
      command.removeForTarget(ctx(), value.id),
    );
    expect(
      await f.db.getRepository(Attachment).findOneBy({ id: value.id }),
    ).toBeNull();
    expect(existsSync(join(uploads, value.filename))).toBe(true);
    expect(JSON.stringify(logs.mock.calls)).toContain(
      'FILE_RECLAMATION_FAILED',
    );
    expect(JSON.stringify(logs.mock.calls)).not.toContain(
      'D3-DELETE-PRIVATE-CANARY',
    );
    const denied = await get(value.id);
    expect(denied.status).toBe(403);
    expect(denied.headers['content-disposition']).toBeUndefined();
    evidence.push({
      operation: 'commit then failed cleanup',
      metadataAbsent: true,
      privateBytesPresent: true,
      downloadStatus: denied.status,
      diagnostics: logs.mock.calls,
    });
    failing.mockRestore();
    await storage.delete(value.filename);
  });
  it('streams the scanned descriptor snapshot despite pathname replacement', async () => {
    const value = await create(),
      gate = barrier();
    scanner.control.beforeReply = gate.pause;
    const pending = get(value.id).then((r) => r);
    await gate.entered;
    unlinkSync(join(uploads, value.filename));
    writeFileSync(
      join(uploads, value.filename),
      '<script>D3 replacement canary</script>',
    );
    gate.release();
    const response = await pending;
    expect(response.status).toBe(200);
    expect(response.text).toBe(fixtureBytes.toString());
    expect(scanner.scans.at(-1)).toEqual(fixtureBytes);
    evidence.push({
      operation: 'download pathname replaced after capture',
      releasedHash: hash(response.text),
      scannedHash: hash(scanner.scans.at(-1)!),
      pathnameNowRejected: true,
    });
    scanner.control.beforeReply = undefined;
    const corrupt = await get(value.id);
    expect(corrupt.status).toBe(400);
    expect(corrupt.headers['content-disposition']).toBeUndefined();
  });
  it('denies release after authority removal during download scanning', async () => {
    const value = await create(),
      gate = barrier();
    scanner.control.beforeReply = gate.pause;
    const pending = get(value.id).then((r) => r);
    await gate.entered;
    await f.remove(f.lead.user.id);
    gate.release();
    try {
      const response = await pending;
      expect(response.status).toBe(403);
      expect(response.text).not.toContain(fixtureBytes.toString());
      expect(response.headers['content-disposition']).toBeUndefined();
      evidence.push({
        operation: 'late download revocation',
        status: response.status,
        releasedProtectedBytes: 0,
      });
    } finally {
      gate.release();
      await f.assign(f.lead.user.id, f.writer.id);
    }
  });
  it('denies a delete-versus-download overlap before headers or bytes', async () => {
    const value = await create(),
      gate = barrier();
    scanner.control.beforeReply = gate.pause;
    const pending = get(value.id).then((r) => r);
    await gate.entered;
    await withTenantScope(app, f.lead.user, () =>
      command.removeForTarget(ctx(), value.id),
    );
    gate.release();
    const response = await pending;
    expect(response.status).toBe(403);
    expect(response.headers['content-disposition']).toBeUndefined();
    expect(response.text).not.toContain(fixtureBytes.toString());
    expect(existsSync(join(uploads, value.filename))).toBe(false);
    evidence.push({
      operation: 'delete versus download',
      status: response.status,
      releasedProtectedBytes: 0,
    });
  });
  it('does not process content when current authorization is unavailable', async () => {
    const before = await state(),
      scans = scanner.scans.length;
    const unavailable = registeredTokenProviders<AuthorizationTargetReader>(
      app,
      AuthorizationTargetReader,
    ).map((reader) =>
      jest
        .spyOn(reader, 'resolve')
        .mockRejectedValue(new Error('D3-AUTHORITY-PRIVATE-CANARY')),
    );
    const response = await request(app.getHttpServer() as App)
      .post(`/projects/${f.a1.id}/attachments`)
      .set('Authorization', `Bearer ${f.tokens.lead}`)
      .attach('file', fixtureBytes, {
        filename: 'fixture.txt',
        contentType: 'text/plain',
      });
    expect(response.status).toBe(503);
    expect(JSON.stringify(response.body)).not.toContain(
      'D3-AUTHORITY-PRIVATE-CANARY',
    );
    expect(
      unavailable.reduce((count, spy) => count + spy.mock.calls.length, 0),
    ).toBeGreaterThan(0);
    expect(scanner.scans.length).toBe(scans);
    expect(await state()).toEqual(before);
  });
  it('rejects a live unavailable scanner without writing or associating', async () => {
    const scannerService = registeredProvider<{
        onModuleDestroy(): void;
        onModuleInit(): void;
      }>(app, 'VirusScanningService'),
      before = await state();
    scannerService.onModuleDestroy();
    try {
      await expect(create()).rejects.toThrow('File scanning unavailable');
      expect(await state()).toEqual(before);
    } finally {
      scannerService.onModuleInit();
    }
  });
  it('projects historical release metadata without physical keys, URLs or raw user relations', async () => {
    const repo = f.db.getRepository(ReleaseAttachment),
      row = await repo.save({
        releaseId: f.release.id,
        uploaderId: f.lead.user.id,
        filename: 'D3-PRIVATE-RELEASE-KEY',
        filepath: 'https://private.invalid/release?token=D3-RELEASE-CAPABILITY',
        fileSize: 4096,
        mimeType: 'application/octet-stream',
      });
    try {
      const response = await request(app.getHttpServer() as App)
        .get(`/projects/${f.a1.id}/releases/${f.release.id}/attachments`)
        .set('Authorization', `Bearer ${f.tokens.lead}`);
      expect(response.status).toBe(200);
      const output = JSON.stringify(response.body);
      expect(output).toContain('4096');
      expect(output).toContain(row.id);
      expect(output).not.toContain('D3-PRIVATE-RELEASE-KEY');
      expect(output).not.toContain('D3-RELEASE-CAPABILITY');
      expect(output).not.toMatch(/"(?:filepath|filename|uploader|release)":/);
    } finally {
      await repo.delete(row.id);
    }
  });
  it('reads bounded history through the actual varchar project ownership edge and denies foreign or revoked readers', async () => {
    const value = await create();
    const path = `/projects/${f.a1.id}/attachments/history`;
    const read = (token = f.tokens.lead) =>
      request(app.getHttpServer() as App)
        .get(path)
        .set('Authorization', `Bearer ${token}`);
    const positive = await read();
    expect(positive.status).toBe(200);
    expect(JSON.stringify(positive.body)).toContain(value.id);
    expect(JSON.stringify(positive.body)).not.toContain(value.filename);
    expect(JSON.stringify(positive.body)).not.toContain('"performedBy":');
    for (const token of [f.tokens.other, f.tokens.foreign])
      expect((await read(token)).status).toBe(403);
    const repo = app.get<IAttachmentRepository>(ATTACHMENT_REPOSITORY_TOKEN);
    const foreignId = randomUUID();
    await f.db.query(
      'INSERT INTO attachment_history ("projectId","attachmentId",filename,"originalName",action,"performedById") VALUES ($1,$2,$3,$4,$5,$6)',
      [
        f.b1.id,
        foreignId,
        'D3-FOREIGN-HISTORY-KEY',
        'foreign.txt',
        'DELETED',
        f.foreign.user.id,
      ],
    );
    try {
      expect(
        await withTenantScope(app, f.lead.user, () =>
          repo.listHistory(f.b1.id),
        ),
      ).toEqual([]);
    } finally {
      await f.db.query(
        'DELETE FROM attachment_history WHERE "attachmentId"=$1',
        [foreignId],
      );
    }
    const gate = barrier(),
      original = repo.listHistory.bind(
        repo,
      ) as IAttachmentRepository['listHistory'];
    jest.spyOn(repo, 'listHistory').mockImplementation(async (...args) => {
      const rows = await original(...args);
      await gate.pause();
      return rows;
    });
    const pending = read().then((r) => r);
    await gate.entered;
    await f.remove(f.lead.user.id);
    gate.release();
    try {
      const revoked = await pending;
      expect(revoked.status).toBe(403);
      expect(JSON.stringify(revoked.body)).not.toContain(value.id);
    } finally {
      gate.release();
      await f.assign(f.lead.user.id, f.writer.id);
    }
  });
  it('enforces the real 30-second scanner ceiling and closes the connection', async () => {
    const before = await state();
    scanner.control.reply = null;
    const started = Date.now();
    await expect(create()).rejects.toThrow('File scanning unavailable');
    expect(Date.now() - started).toBeGreaterThanOrEqual(29500);
    await new Promise<void>((resolve) => setTimeout(resolve, 20));
    expect(scanner.connections()).toBe(0);
    expect(await state()).toEqual(before);
    evidence.push({
      operation: 'real scanner timeout',
      elapsedMs: Date.now() - started,
      openScannerConnections: scanner.connections(),
      ...(await state()),
    });
  }, 45000);
});

describe('D3 actual S3-compatible private storage adapter', () => {
  let provider: S3StorageProvider,
    client: S3Client,
    endpoint: string,
    bucket: string,
    controlPath: string;
  const owned = new Set<string>();
  const control = (value: { failPut?: boolean; failDelete?: boolean }) =>
    configureOwnedS3Fixture(controlPath, endpoint, bucket, value);
  const keys = async () =>
    (
      (await client.send(new ListObjectsV2Command({ Bucket: bucket })))
        .Contents ?? []
    )
      .map((o) => o.Key)
      .sort();
  beforeAll(() => {
    endpoint = process.env.TEST_S3_ENDPOINT ?? '';
    bucket = process.env.TEST_S3_BUCKET ?? '';
    controlPath = process.env.TEST_S3_CONTROL ?? '';
    const url = new URL(endpoint);
    expect(url.hostname).toBe('127.0.0.1');
    expect(bucket).toBe('d3-private-fixture');
    expect(existsSync(controlPath)).toBe(true);
    control({});
    const config = {
      AWS_ENDPOINT: endpoint,
      AWS_S3_BUCKET: bucket,
      AWS_S3_REGION: 'us-east-1',
      AWS_ACCESS_KEY_ID: 'S3RVER',
      AWS_SECRET_ACCESS_KEY: 'S3RVER',
    };
    provider = new S3StorageProvider(new ConfigService(config));
    client = new S3Client({
      endpoint,
      region: 'us-east-1',
      forcePathStyle: true,
      credentials: { accessKeyId: 'S3RVER', secretAccessKey: 'S3RVER' },
    });
  });
  afterEach(() => control({}));
  afterAll(async () => {
    control({});
    for (const key of owned) await provider.delete(key);
    provider?.onModuleDestroy();
    client?.destroy();
    emitEvidence('D3_STORE');
  });
  it('stores exactly the accepted byte snapshot privately and leaves remote delivery unavailable', async () => {
    const filename = randomUUID(),
      key = await provider.upload(fixtureBytes, {
        filename,
        originalName: 'fixture.txt',
        mimeType: 'text/plain',
        size: fixtureBytes.length,
      });
    owned.add(key);
    const object = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    );
    expect(object.Body).toBeDefined();
    const stored = Buffer.from(await object.Body!.transformToByteArray());
    expect(stored).toEqual(fixtureBytes);
    expect(object.ContentType).toBe('text/plain');
    const anonymous = await fetch(`${endpoint}/${bucket}/${key}`);
    expect(anonymous.status).toBe(403);
    expect(await anonymous.text()).not.toContain(fixtureBytes.toString());
    await expect(provider.read()).rejects.toThrow(
      'Remote attachment delivery unavailable',
    );
    evidence.push({
      operation: 'real S3-compatible put/get',
      keyHash: hash(key),
      storedHash: hash(stored),
      anonymousStatus: anonymous.status,
      contentType: object.ContentType,
    });
  });
  it('rejects forged keys before writes and preserves the store on failed writes', async () => {
    const before = await keys();
    for (const filename of [
      '../escape',
      '/absolute',
      'attachments/foreign',
      'https://foreign.invalid/key',
    ])
      await expect(
        provider.upload(fixtureBytes, {
          filename,
          originalName: 'fixture.txt',
          mimeType: 'text/plain',
          size: fixtureBytes.length,
        }),
      ).rejects.toThrow();
    expect(await keys()).toEqual(before);
    await expect(
      provider.delete('reports/foreign-private-key'),
    ).rejects.toThrow('Invalid file reference');
    await expect(provider.exists('attachments/../foreign')).rejects.toThrow(
      'Invalid file reference',
    );
    control({ failPut: true });
    await expect(
      provider.upload(fixtureBytes, {
        filename: randomUUID(),
        originalName: 'fixture.txt',
        mimeType: 'text/plain',
        size: fixtureBytes.length,
      }),
    ).rejects.toThrow('File storage unavailable');
    expect(await keys()).toEqual(before);
    evidence.push({
      operation: 'real S3-compatible write failure',
      before,
      after: await keys(),
    });
  });
  it('retains failed deletion as failure and permits scoped retry/recovery', async () => {
    const key = await provider.upload(fixtureBytes, {
      filename: randomUUID(),
      originalName: 'fixture.txt',
      mimeType: 'text/plain',
      size: fixtureBytes.length,
    });
    owned.add(key);
    control({ failDelete: true });
    await expect(provider.delete(key)).rejects.toThrow();
    expect(await provider.exists(key)).toBe(true);
    evidence.push({
      operation: 'real S3-compatible deletion failure',
      keyHash: hash(key),
      present: true,
    });
    control({});
    await provider.delete(key);
    expect(await provider.exists(key)).toBe(false);
    evidence.push({
      operation: 'scoped S3-compatible recovery',
      keyHash: hash(key),
      present: false,
    });
  });
});
