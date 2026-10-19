import { FileContentService } from './file-content.service';
import { EventEmitter } from 'node:events';
import * as net from 'node:net';
import { VirusScanningService } from './virus-scanning.service';

class Connection extends EventEmitter {
  write = jest.fn<void, [string | Buffer]>();
  destroy = jest.fn(() => this.emit('close'));
}
let socket: Connection;
let scanner: VirusScanningService;
function service(enabled = true) {
  scanner = new VirusScanningService({
    enabled,
    host: 'localhost',
    port: 3310,
  });
  return scanner;
}
const bytes = Buffer.from('D3 fixture: scanner bytes');
beforeEach(() => {
  socket = new Connection();
  jest
    .spyOn(net, 'createConnection')
    .mockImplementation(() => socket as unknown as net.Socket);
});
afterEach(() => {
  scanner?.onModuleDestroy();
  jest.restoreAllMocks();
  jest.useRealTimers();
});
function reply(message: string) {
  socket.emit('connect');
  socket.emit('data', Buffer.from(message));
  socket.emit('end');
}
it('retains disabled scanning without initializing or scanning', async () => {
  const s = service(false);
  s.onModuleInit();
  const content = new FileContentService(s, {
    available: true,
    validate: () => 'text/plain',
  });
  await expect(content.accept(bytes)).rejects.toThrow(
    'File scanning unavailable',
  );
  await expect(s.scanBytes(bytes)).resolves.toBe('UNAVAILABLE');
  expect(net.createConnection).not.toHaveBeenCalled();
});
it('rejects enabled uploads before scanner initialization', async () => {
  await expect(service().scanBytes(bytes)).resolves.toBe('UNAVAILABLE');
  expect(net.createConnection).not.toHaveBeenCalled();
});
it.each([new Error('synthetic initialization failure'), null])(
  'retains unavailable state after initialization error %p',
  async (error: unknown) => {
    const s = service();
    s.onModuleInit();
    const attempt = s.scanBytes(bytes);
    socket.emit('error', error);
    await expect(attempt).resolves.toBe('UNAVAILABLE');
    expect(socket.destroy).toHaveBeenCalled();
  },
);
it('accepts an explicitly clean scanner verdict', async () => {
  const s = service();
  s.onModuleInit();
  const attempt = s.scanBytes(bytes);
  reply('stream: OK\0');
  await expect(attempt).resolves.toBe('CLEAN');
  expect(socket.write.mock.calls[2][0]).toEqual(bytes);
  expect(socket.destroy).toHaveBeenCalled();
});
it('rejects malware after the existing cleanup attempt', async () => {
  const s = service();
  s.onModuleInit();
  const attempt = s.scanBytes(bytes);
  reply('stream: synthetic-malware FOUND\0');
  await expect(attempt).resolves.toBe('INFECTED');
  expect(socket.destroy).toHaveBeenCalled();
});
it.each([new Error('synthetic scan failure'), null])(
  'rejects scanner error %p',
  async (error: unknown) => {
    const s = service();
    s.onModuleInit();
    const attempt = s.scanBytes(bytes);
    socket.emit('error', error);
    await expect(attempt).resolves.toBe('UNAVAILABLE');
    expect(socket.destroy).toHaveBeenCalled();
  },
);
it('does not turn failed malware cleanup into acceptance', async () => {
  const s = service();
  s.onModuleInit();
  const attempt = s.scanBytes(bytes);
  socket.destroy.mockImplementation(() => true);
  reply('stream: synthetic-malware FOUND\0');
  await expect(attempt).resolves.toBe('INFECTED');
});
it.each([
  '',
  'stream: OK',
  'stream: OK\0extra',
  'null',
  'stream: bad ERROR\0',
  'x'.repeat(4097),
])('rejects malformed or failed response %p', async (response) => {
  const s = service();
  s.onModuleInit();
  const attempt = s.scanBytes(bytes);
  reply(response);
  await expect(attempt).resolves.not.toBe('CLEAN');
  expect(socket.destroy).toHaveBeenCalled();
});
it('enforces the 30 second ceiling and ignores delayed CLEAN', async () => {
  jest.useFakeTimers();
  const s = service();
  s.onModuleInit();
  const attempt = s.scanBytes(bytes);
  jest.advanceTimersByTime(30000);
  await expect(attempt).resolves.toBe('TIMEOUT');
  reply('stream: OK\0');
  await expect(attempt).resolves.toBe('TIMEOUT');
  expect(socket.destroy).toHaveBeenCalled();
});
it('closes owned connections on cancellation and module teardown', async () => {
  const s = service();
  s.onModuleInit();
  const abort = new AbortController();
  const attempt = s.scanBytes(bytes, abort.signal);
  abort.abort();
  await expect(attempt).resolves.toBe('UNAVAILABLE');
  expect(socket.destroy).toHaveBeenCalled();
  const shutdown = s.scanBytes(bytes);
  s.onModuleDestroy();
  await expect(shutdown).resolves.toBe('UNAVAILABLE');
});
