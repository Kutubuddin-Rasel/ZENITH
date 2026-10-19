import {
  constants,
  openSync,
  closeSync,
  fstatSync,
  readSync,
  ftruncateSync,
  writeSync,
} from 'node:fs';
import { BadRequestException } from '@nestjs/common';
import { createServer, Socket } from 'node:net';
import type { FileContentPolicy } from '../../src/attachments';

/** Synthetic ASCII fixture grammar only; this is never bound by a production module. */
export const syntheticFilePolicy: FileContentPolicy = Object.freeze({
  available: true,
  validate(bytes: Buffer, detected?: string): string {
    const text = bytes.toString('utf8');
    if (
      detected ||
      (!/^D3 fixture: [a-zA-Z0-9 .,!\r\n-]+$/.test(text) &&
        text !== 'C4 synthetic protected attachment bytes')
    )
      throw new BadRequestException('File content rejected');
    return 'text/plain';
  },
});
export const fixtureBytes = Buffer.from('D3 fixture: safe private bytes');

/** Owned loopback clamd protocol peer. Exercises the actual scanner transport, not malware efficacy. */
export async function startFileScanner() {
  const sockets = new Set<Socket>();
  const scans: Buffer[] = [];
  const control: { reply: string | null; beforeReply?: () => Promise<void> } = {
    reply: 'stream: OK\0',
  };
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
    socket.on('error', () => socket.destroy());
    let pending = Buffer.alloc(0),
      header = false,
      total = 0,
      completed = false;
    const chunks: Buffer[] = [];
    socket.on('data', (data: Buffer) => {
      if (completed) return socket.destroy();
      pending = Buffer.concat([pending, data]);
      if (pending.length > 11 * 1024 * 1024) return socket.destroy();
      if (!header) {
        if (pending.length < 10) return;
        if (pending.subarray(0, 10).toString() !== 'zINSTREAM\0')
          return socket.destroy();
        pending = pending.subarray(10);
        header = true;
      }
      while (pending.length >= 4) {
        const length = pending.readUInt32BE(0);
        if (length > 10 * 1024 * 1024 || total + length > 10 * 1024 * 1024)
          return socket.destroy();
        if (pending.length < 4 + length) return;
        chunks.push(pending.subarray(4, 4 + length));
        total += length;
        pending = pending.subarray(4 + length);
        if (length === 0) {
          completed = true;
          scans.push(Buffer.concat(chunks));
          void (async () => {
            await control.beforeReply?.();
            if (control.reply !== null && !socket.destroyed)
              socket.end(control.reply);
          })().catch(() => socket.destroy());
          return;
        }
      }
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string')
    throw new Error('Owned scanner fixture failed to bind');
  return {
    config: { host: '127.0.0.1', port: address.port, enabled: true },
    control,
    scans,
    connections: () => sockets.size,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    },
  };
}

import { NestExpressApplication } from '@nestjs/platform-express';
import { sensitiveFixture } from './sensitive-visibility.fixture';
import { Permission } from '../../src/rbac/entities/permission.entity';
import { Role } from '../../src/rbac/entities/role.entity';
import { Sprint } from '../../src/sprints/entities/sprint.entity';
import { Comment } from '../../src/comments/entities/comment.entity';
import { Release } from '../../src/releases/entities/release.entity';

export async function fileContentFixture(app: NestExpressApplication) {
  const f = await sensitiveFixture(app);
  const permissions = [...f.role.permissions];
  for (const key of [
    'attachments:create',
    'attachments:delete',
    'issues:create',
    'releases:update',
  ]) {
    const [resource, action] = key.split(':');
    const repo = f.db.getRepository(Permission);
    const permission =
      (await repo.findOneBy({ resource, action })) ??
      (await repo.save({
        resource,
        action,
        description: 'D3 disposable fixture writer',
      }));
    if (!permissions.some((p) => p.id === permission.id))
      permissions.push(permission);
  }
  const writer = await f.db.getRepository(Role).save({
    name: `D3 fixture writer ${f.a1.id}`,
    organizationId: f.a1.organizationId,
    isSystemRole: false,
    permissions,
  });
  await f.assign(f.lead.user.id, writer.id);
  const sprint = await f.db.getRepository(Sprint).save({
    projectId: f.a1.id,
    name: 'D3 fixture sprint',
    startDate: '2026-01-01',
    endDate: '2026-01-15',
  });
  const comment = await f.db.getRepository(Comment).save({
    issueId: f.issues[0].id,
    authorId: f.lead.user.id,
    content: 'D3 fixture comment',
  });
  const release = await f.db
    .getRepository(Release)
    .save({ projectId: f.a1.id, name: 'D3 fixture release' });
  return { ...f, writer, sprint, comment, release };
}

/** Fault controls may rewrite only the regular owned file issued by our loopback fixture. */
export function configureOwnedS3Fixture(
  path: string,
  endpoint: string,
  bucket: string,
  flags: { failPut?: boolean; failDelete?: boolean },
): void {
  const file = openSync(
    path,
    constants.O_RDWR | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = fstatSync(file);
    if (
      !stat.isFile() ||
      stat.nlink !== 1 ||
      stat.size > 4096 ||
      (process.getuid && stat.uid !== process.getuid())
    )
      throw new Error('Owned S3 fixture control required');
    const bytes = Buffer.alloc(4097),
      length = readSync(file, bytes, 0, bytes.length, 0);
    const raw: unknown = JSON.parse(bytes.subarray(0, length).toString('utf8'));
    if (!raw || typeof raw !== 'object')
      throw new Error('Owned S3 fixture control required');
    const proof = raw as Record<string, unknown>;
    if (
      proof.fixture !== 'zenith-d3-owned-s3' ||
      proof.endpoint !== endpoint ||
      proof.bucket !== bucket ||
      !Number.isInteger(proof.pid)
    )
      throw new Error('Owned S3 fixture control required');
    const output = JSON.stringify({
      fixture: proof.fixture,
      endpoint,
      bucket,
      pid: proof.pid,
      ...flags,
    });
    ftruncateSync(file, 0);
    writeSync(file, output, 0, 'utf8');
  } finally {
    closeSync(file);
  }
}
