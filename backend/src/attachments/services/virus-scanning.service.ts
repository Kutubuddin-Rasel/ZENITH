import {
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { FILE_SCANNER_SETTINGS } from '../constants/attachments.tokens';
import type { FileScannerSettings } from '../interfaces/attachments.interfaces';
import { createConnection, Socket } from 'node:net';

export type ScanOutcome =
  | 'CLEAN'
  | 'INFECTED'
  | 'ERROR'
  | 'TIMEOUT'
  | 'UNAVAILABLE'
  | 'UNSUPPORTED';
export const SCANNER_TIMEOUT_MS = 30000;

/** Existing ClamAV scanner, with owned INSTREAM sockets so aborts cannot publish later. */
@Injectable()
export class VirusScanningService implements OnModuleInit, OnModuleDestroy {
  private ready = false;
  private readonly sockets = new Set<Socket>();
  constructor(
    @Inject(FILE_SCANNER_SETTINGS) private readonly config: FileScannerSettings,
  ) {}

  onModuleInit(): void {
    this.ready = this.config.enabled === true;
  }

  onModuleDestroy(): void {
    this.ready = false;
    for (const socket of this.sockets) socket.destroy();
    this.sockets.clear();
  }

  async scanBytes(bytes: Buffer, signal?: AbortSignal): Promise<ScanOutcome> {
    if (!this.ready || signal?.aborted) return 'UNAVAILABLE';
    const host = this.config.host;
    const port = Number(this.config.port);
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535)
      return 'UNAVAILABLE';
    if (
      !Buffer.isBuffer(bytes) ||
      bytes.length === 0 ||
      bytes.length > 10 * 1024 * 1024
    )
      return 'UNSUPPORTED';
    return new Promise<ScanOutcome>((resolve) => {
      let settled = false;
      let response = Buffer.alloc(0);
      const socket = createConnection({ host, port });
      this.sockets.add(socket);
      const finish = (outcome: ScanOutcome) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        this.sockets.delete(socket);
        socket.destroy();
        resolve(outcome);
      };
      const abort = () => finish('UNAVAILABLE');
      const timer = setTimeout(() => finish('TIMEOUT'), SCANNER_TIMEOUT_MS);
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) return abort();
      socket.once('connect', () => {
        const length = Buffer.alloc(4);
        length.writeUInt32BE(bytes.length);
        socket.write('zINSTREAM\0');
        socket.write(length);
        socket.write(bytes);
        socket.write(Buffer.alloc(4));
      });
      socket.on('data', (chunk: Buffer) => {
        if (response.length + chunk.length > 4096) return finish('UNSUPPORTED');
        response = Buffer.concat([response, chunk]);
      });
      socket.once('end', () => {
        const reply = response.toString('utf8');
        if (reply === 'stream: OK\0' || reply === 'stream: OK\n')
          finish('CLEAN');
        else if (/^stream: [\x20-\x7e]{1,256} FOUND[\0\n]$/.test(reply))
          finish('INFECTED');
        else if (/ ERROR[\0\n]$/.test(reply)) finish('ERROR');
        else finish('UNSUPPORTED');
      });
      socket.once('error', () => finish('UNAVAILABLE'));
      socket.once('close', () => finish('UNAVAILABLE'));
    }).catch(() => 'ERROR');
  }
}
