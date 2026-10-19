import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  FileContentService,
  unavailableContentPolicy,
} from './file-content.service';
import { VirusScanningService, ScanOutcome } from './virus-scanning.service';

const bytes = Buffer.from('D3 fixture: safe bytes');
const policy = {
  available: true,
  validate: (value: Buffer, detected?: string) => {
    if (detected || !/^D3 fixture: [a-z ]+$/.test(value.toString('utf8')))
      throw new BadRequestException('File content rejected');
    return 'text/plain';
  },
};
function fixture(outcome: ScanOutcome = 'CLEAN') {
  const scanner = { scanBytes: jest.fn().mockResolvedValue(outcome) };
  const service = new FileContentService(
    scanner as unknown as VirusScanningService,
    policy,
  );
  return { service, scanner };
}
it('has no production content or scanner approval by default', async () => {
  const scanner = { scanBytes: jest.fn() };
  const service = new FileContentService(
    scanner as unknown as VirusScanningService,
    unavailableContentPolicy,
  );
  await expect(service.accept(bytes)).rejects.toBeInstanceOf(
    ServiceUnavailableException,
  );
  expect(scanner.scanBytes).not.toHaveBeenCalled();
});
it('binds validation and scanning to an owned copy, ignoring caller mutation', async () => {
  const { service, scanner } = fixture();
  const input = Buffer.from(bytes);
  const attempt = service.accept(input);
  input.fill(0);
  const accepted = await attempt;
  expect(accepted.bytes).toEqual(bytes);
  expect(scanner.scanBytes).toHaveBeenCalledWith(accepted.bytes, undefined);
  expect(accepted.mimeType).toBe('text/plain');
});
it.each([
  'INFECTED',
  'ERROR',
  'TIMEOUT',
  'UNAVAILABLE',
  'UNSUPPORTED',
] as const)('rejects scanner %s before publication', async (outcome) => {
  await expect(fixture(outcome).service.accept(bytes)).rejects.toThrow();
});
it('rejects unsupported signatures, corrupt bytes, and claimed MIME spoofing', async () => {
  const { service, scanner } = fixture();
  for (const value of [
    Buffer.from('<svg onload="alert(1)"/>'),
    Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    Buffer.from([0xff, 0xfe]),
  ])
    await expect(service.accept(value)).rejects.toThrow();
  await expect(service.accept(bytes, undefined, 'image/png')).rejects.toThrow();
  expect(scanner.scanBytes).not.toHaveBeenCalled();
});
it('rejects absent, empty, oversized, and cancelled input', async () => {
  const { service, scanner } = fixture();
  await expect(service.accept(Buffer.alloc(0))).rejects.toThrow();
  await expect(
    service.accept(Buffer.alloc(10 * 1024 * 1024 + 1)),
  ).rejects.toThrow();
  const abort = new AbortController();
  abort.abort();
  await expect(service.accept(bytes, abort.signal)).rejects.toThrow();
  expect(scanner.scanBytes).not.toHaveBeenCalled();
});
