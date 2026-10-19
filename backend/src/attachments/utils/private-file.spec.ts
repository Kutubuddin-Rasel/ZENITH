import { configureOwnedS3Fixture } from '../../../test/harness/file-content-fixture';
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import * as fileIO from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import {
  writeFile,
  unlink,
  symlink,
  link,
  mkdir,
  rmdir,
} from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { instanceToPlain } from 'class-transformer';
import {
  readPrivateFile,
  writePrivateFile,
  deletePrivateFile,
  privateRoot,
} from './private-file';
import {
  UPLOADS_ROOT,
  resolveSafeFilePath,
} from '../config/path-security.config';
import { Attachment } from '../entities/attachment.entity';
import { AttachmentHistory } from '../entities/attachment-history.entity';
import { ReleaseAttachment } from '../../releases/entities/release-attachment.entity';
import { safeStoredOutput } from '../../common/serialization/public-view';

const owned = new Set<string>();
function key() {
  const name = `d3-unit-${randomUUID()}`;
  owned.add(name);
  return name;
}
beforeEach(() => privateRoot());
afterEach(async () => {
  for (const name of owned) {
    await unlink(join(UPLOADS_ROOT, name)).catch(() => undefined);
    await rmdir(join(UPLOADS_ROOT, name)).catch(() => undefined);
  }
  owned.clear();
  jest.restoreAllMocks();
});
it.each([
  '../escape',
  '/absolute',
  'a/b',
  'a\\b',
  '..',
  'https://private.invalid/key',
  'attachments/provider',
  'x\0y',
  'a..b',
])('rejects unsafe key %p instead of repairing it', async (value) => {
  expect(() => resolveSafeFilePath(value)).toThrow();
  await expect(readPrivateFile(value)).rejects.toThrow();
  await expect(writePrivateFile(value, Buffer.from('x'))).rejects.toThrow();
  await expect(deletePrivateFile(value)).rejects.toThrow();
});
it('creates exclusively, reads the owned bytes, and cannot overwrite an existing object', async () => {
  const name = key();
  await writePrivateFile(name, Buffer.from('first'));
  await expect(
    writePrivateFile(name, Buffer.from('replacement')),
  ).rejects.toThrow();
  await expect(readPrivateFile(name)).resolves.toEqual(Buffer.from('first'));
  await deletePrivateFile(name);
  await deletePrivateFile(name);
  await expect(readPrivateFile(name)).rejects.toThrow('File not found');
});
it('reclaims a genuinely created partial local object after a write failure', async () => {
  const name = key(),
    original = fileIO.open;
  jest
    .spyOn(fileIO, 'open')
    .mockImplementation(async (...args: Parameters<typeof fileIO.open>) => {
      const file = await original(...args),
        write = file.writeFile.bind(file) as typeof file.writeFile;
      jest.spyOn(file, 'writeFile').mockImplementationOnce(async () => {
        await write(Buffer.from('partial fixture bytes'));
        throw new Error('D3-LOCAL-WRITE-CANARY');
      });
      return file;
    });
  await expect(
    writePrivateFile(name, Buffer.from('accepted bytes')),
  ).rejects.toThrow('D3-LOCAL-WRITE-CANARY');
  await expect(fileIO.stat(join(UPLOADS_ROOT, name))).rejects.toMatchObject({
    code: 'ENOENT',
  });
});

it('rejects symlinks, hardlinks, directories and special files without blocking', async () => {
  const original = key(),
    symbolic = key(),
    hard = key(),
    directory = key(),
    fifo = key();
  await writeFile(join(UPLOADS_ROOT, original), 'owned');
  await symlink(join(UPLOADS_ROOT, original), join(UPLOADS_ROOT, symbolic));
  await link(join(UPLOADS_ROOT, original), join(UPLOADS_ROOT, hard));
  await mkdir(join(UPLOADS_ROOT, directory));
  execFileSync('mkfifo', [join(UPLOADS_ROOT, fifo)]);
  for (const value of [original, symbolic, hard, directory, fifo])
    await expect(readPrivateFile(value)).rejects.toThrow();
  await expect(deletePrivateFile(symbolic)).rejects.toThrow();
});
it('bounds descriptor capture and respects cancellation', async () => {
  const name = key();
  await writeFile(join(UPLOADS_ROOT, name), Buffer.alloc(10 * 1024 * 1024 + 1));
  await expect(readPrivateFile(name)).rejects.toThrow();
  const abort = new AbortController();
  abort.abort();
  await expect(readPrivateFile(name, abort.signal)).rejects.toThrow();
  await expect(
    writePrivateFile(key(), Buffer.from('x'), abort.signal),
  ).rejects.toThrow();
});
it('allowlists raw entities, spreads, nested relations, arrays, pages, JSON and class-transformer', () => {
  const canary = 'https://private.invalid/SECRET-D3-CAPABILITY';
  const models = [
    new Attachment(),
    new AttachmentHistory(),
    new ReleaseAttachment(),
  ];
  for (const model of models) {
    Object.assign(model, {
      id: randomUUID(),
      filename: 'private-provider-key',
      filepath: canary,
      originalName: canary,
      uploader: { secret: canary },
      performedBy: { token: canary },
      provider: { url: canary },
      mimeType: { token: canary },
      fileSize: { secret: canary },
      createdAt: { provider: canary },
    });
    const variants = [
      model,
      safeStoredOutput({ ...model }),
      instanceToPlain(model),
      safeStoredOutput({ data: [{ ...model }], meta: { page: 1 } }),
    ];
    for (const variant of variants) {
      const output = JSON.stringify(variant);
      expect(output).not.toContain('private-provider-key');
      expect(output).not.toContain(canary);
    }
  }
});

it('preserves bounded legacy PostgreSQL bigint size metadata without forwarding opaque values', () => {
  const attachment = Object.assign(new ReleaseAttachment(), {
    id: randomUUID(),
    fileSize: '4096',
  });
  expect(JSON.parse(JSON.stringify(attachment)) as unknown).toMatchObject({
    fileSize: '4096',
  });
  expect(instanceToPlain(attachment)).toMatchObject({ fileSize: '4096' });
  Object.assign(attachment, { fileSize: '1234567890123456789' });
  expect(JSON.stringify(attachment)).not.toContain('1234567890123456789');
});

it('refuses unrelated files and symlink substitutions for fixture fault controls', () => {
  const root = mkdtempSync(join(tmpdir(), 'zenith-d3-control-test-')),
    path = join(root, 'control.json'),
    alias = join(root, 'alias.json'),
    endpoint = 'http://127.0.0.1:3310';
  try {
    writeFileSync(path, '{"ownerData":"unchanged"}', { mode: 0o600 });
    expect(() =>
      configureOwnedS3Fixture(path, endpoint, 'd3-private-fixture', {
        failPut: true,
      }),
    ).toThrow();
    expect(readFileSync(path, 'utf8')).toBe('{"ownerData":"unchanged"}');
    writeFileSync(
      path,
      JSON.stringify({
        fixture: 'zenith-d3-owned-s3',
        endpoint,
        bucket: 'd3-private-fixture',
        pid: process.pid,
      }),
    );
    symlinkSync(path, alias);
    expect(() =>
      configureOwnedS3Fixture(alias, endpoint, 'd3-private-fixture', {}),
    ).toThrow();
    configureOwnedS3Fixture(path, endpoint, 'd3-private-fixture', {
      failDelete: true,
    });
    expect(JSON.parse(readFileSync(path, 'utf8')) as unknown).toMatchObject({
      fixture: 'zenith-d3-owned-s3',
      failDelete: true,
    });
  } finally {
    rmSync(root, { recursive: true });
  }
});
