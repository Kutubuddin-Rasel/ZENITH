import { ForbiddenException, Logger, NotFoundException } from '@nestjs/common';
import { constants, lstatSync, mkdirSync, realpathSync, Stats } from 'node:fs';
import { lstat, open, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {
  UPLOADS_ROOT,
  resolveSafeFilePath,
} from '../config/path-security.config';
import {
  ATTACHMENT_MAX_FILE_SIZE,
  assertNotCancelled,
} from '../services/file-content.service';

export function privateRoot(): Stats {
  mkdirSync(UPLOADS_ROOT, { recursive: true, mode: 0o700 });
  const root = lstatSync(UPLOADS_ROOT);
  if (
    !root.isDirectory() ||
    root.isSymbolicLink() ||
    realpathSync(UPLOADS_ROOT) !== UPLOADS_ROOT
  )
    throw new ForbiddenException('Invalid file reference');
  return root;
}
function sameRoot(before: Stats): void {
  const after = privateRoot();
  if (before.dev !== after.dev || before.ino !== after.ino)
    throw new ForbiddenException('Invalid file reference');
}
export function cleanupFailure(
  logger: Logger,
  key: string,
  operation: 'upload' | 'rollback' | 'delete',
): void {
  logger.error({
    code: 'FILE_RECLAMATION_FAILED',
    operation,
    objectHash: createHash('sha256').update(key).digest('hex'),
  });
}
function missing(error: unknown): boolean {
  return (
    !!error &&
    typeof error === 'object' &&
    'code' in error &&
    error.code === 'ENOENT'
  );
}

export async function readPrivateFile(
  key: string,
  signal?: AbortSignal,
): Promise<Buffer> {
  const filePath = resolveSafeFilePath(key),
    root = privateRoot();
  assertNotCancelled(signal);
  const file = await open(
    filePath,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  ).catch((error: unknown) => {
    if (missing(error)) throw new NotFoundException('File not found');
    throw new ForbiddenException('Invalid file reference');
  });
  try {
    sameRoot(root);
    const before = await file.stat();
    if (
      !before.isFile() ||
      before.nlink !== 1 ||
      before.size > ATTACHMENT_MAX_FILE_SIZE
    )
      throw new ForbiddenException('Invalid file reference');
    const bytes = Buffer.alloc(before.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      assertNotCancelled(signal);
      const result = await file.read(
        bytes,
        offset,
        bytes.length - offset,
        offset,
      );
      if (result.bytesRead === 0) break;
      offset += result.bytesRead;
    }
    const after = await file.stat();
    if (
      offset !== before.size ||
      before.size !== after.size ||
      before.mtimeMs !== after.mtimeMs ||
      before.ctimeMs !== after.ctimeMs
    )
      throw new ForbiddenException('Invalid file reference');
    assertNotCancelled(signal);
    return bytes.subarray(0, offset);
  } finally {
    await file.close();
  }
}

export async function writePrivateFile(
  key: string,
  bytes: Buffer,
  signal?: AbortSignal,
): Promise<void> {
  const filePath = resolveSafeFilePath(key),
    root = privateRoot();
  assertNotCancelled(signal);
  const file = await open(filePath, 'wx', 0o600);
  try {
    sameRoot(root);
    assertNotCancelled(signal);
    await file.writeFile(bytes, { signal });
    assertNotCancelled(signal);
  } catch (error) {
    try {
      sameRoot(root);
      await unlink(filePath);
    } catch {
      cleanupFailure(new Logger('PrivateFile'), key, 'upload');
    }
    throw error;
  } finally {
    await file.close();
  }
}

export async function deletePrivateFile(key: string): Promise<void> {
  const filePath = resolveSafeFilePath(key),
    root = privateRoot();
  try {
    const file = await lstat(filePath);
    if (!file.isFile() || file.isSymbolicLink() || file.nlink !== 1)
      throw new ForbiddenException('Invalid file reference');
    sameRoot(root);
    await unlink(filePath);
  } catch (error) {
    if (!missing(error)) throw error;
  }
}
