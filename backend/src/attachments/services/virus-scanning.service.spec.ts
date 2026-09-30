import {
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as NodeClam from 'clamscan';
import { VirusScanningService } from './virus-scanning.service';

const mockInit = jest.fn<
  ReturnType<NodeClam['init']>,
  Parameters<NodeClam['init']>
>();
const mockScan = jest.fn<
  ReturnType<NodeClam['isInfected']>,
  Parameters<NodeClam['isInfected']>
>();
jest.mock(
  'clamscan',
  () =>
    class {
      init(
        ...args: Parameters<NodeClam['init']>
      ): ReturnType<NodeClam['init']> {
        return mockInit(...args);
      }
      isInfected(
        ...args: Parameters<NodeClam['isInfected']>
      ): ReturnType<NodeClam['isInfected']> {
        return mockScan(...args);
      }
    },
);

const file = '/synthetic/upload';
function service(enabled = true) {
  return new VirusScanningService(
    new ConfigService({ CLAMAV_ENABLED: enabled ? 'true' : 'false' }),
  );
}
beforeEach(() => {
  mockInit.mockReset().mockResolvedValue(new NodeClam());
  mockScan
    .mockReset()
    .mockResolvedValue({ file, isInfected: false, viruses: [] });
  jest.spyOn(fs.promises, 'unlink').mockResolvedValue(undefined);
});
afterEach(() => jest.restoreAllMocks());

it('retains disabled scanning without initializing or scanning', async () => {
  const scanner = service(false);
  await scanner.onModuleInit();
  await scanner.scanFile(file);
  expect(mockInit).not.toHaveBeenCalled();
  expect(mockScan).not.toHaveBeenCalled();
});
it('rejects enabled uploads before scanner initialization', async () => {
  await expect(service().scanFile(file)).rejects.toBeInstanceOf(
    ServiceUnavailableException,
  );
  expect(mockScan).not.toHaveBeenCalled();
});
it.each([new Error('synthetic initialization failure'), null])(
  'retains unavailable state after initialization error %p',
  async (error: unknown) => {
    mockInit.mockRejectedValueOnce(error);
    const scanner = service();
    await expect(scanner.onModuleInit()).resolves.toBeUndefined();
    await expect(scanner.scanFile(file)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(mockScan).not.toHaveBeenCalled();
  },
);
it('accepts an explicitly clean scanner verdict', async () => {
  const scanner = service();
  await scanner.onModuleInit();
  await expect(scanner.scanFile(file)).resolves.toBeUndefined();
  expect(mockScan).toHaveBeenCalledWith(file);
  expect(fs.promises.unlink).not.toHaveBeenCalled();
});
it('rejects malware after the existing cleanup attempt', async () => {
  const scanner = service();
  await scanner.onModuleInit();
  mockScan.mockResolvedValueOnce({
    file,
    isInfected: true,
    viruses: ['synthetic-malware'],
  });
  await expect(scanner.scanFile(file)).rejects.toBeInstanceOf(
    UnprocessableEntityException,
  );
  expect(fs.promises.unlink).toHaveBeenCalledWith(file);
});
it.each([new Error('synthetic scan failure'), null])(
  'rejects scanner error %p',
  async (error: unknown) => {
    const scanner = service();
    await scanner.onModuleInit();
    mockScan.mockRejectedValueOnce(error);
    await expect(scanner.scanFile(file)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  },
);
it('does not turn failed malware cleanup into acceptance', async () => {
  const scanner = service();
  await scanner.onModuleInit();
  mockScan.mockResolvedValueOnce({ file, isInfected: true, viruses: [] });
  jest
    .spyOn(fs.promises, 'unlink')
    .mockRejectedValueOnce(new Error('synthetic cleanup failure'));
  await expect(scanner.scanFile(file)).rejects.toBeInstanceOf(
    UnprocessableEntityException,
  );
});
