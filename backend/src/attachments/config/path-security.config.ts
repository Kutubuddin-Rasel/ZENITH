import { ForbiddenException } from '@nestjs/common';
import * as path from 'node:path';

export const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');

/** Never repair a supplied key: remote keys, separators and traversal are invalid. */
export function resolveSafeFilePath(filename: string): string {
  if (
    typeof filename !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,199}$/.test(filename) ||
    filename.includes('..')
  )
    throw new ForbiddenException('Invalid file reference');
  return path.join(UPLOADS_ROOT, filename);
}

export function isPathWithinUploads(filePath: string): boolean {
  return (
    typeof filePath === 'string' &&
    path.dirname(path.resolve(filePath)) === UPLOADS_ROOT
  );
}
