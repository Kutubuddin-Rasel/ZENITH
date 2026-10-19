import { ConfigService } from '@nestjs/config';
import { PassThrough } from 'stream';
import * as path from 'path';
import type {
  UploadApiOptions,
  UploadApiResponse,
  UploadResponseCallback,
} from 'cloudinary';
import { CloudinaryStorageProvider } from './cloudinary-storage.provider';
import { LocalDiskProvider } from './local-disk.provider';
import { ForbiddenException } from '@nestjs/common';
import { UPLOADS_ROOT } from '../../config/path-security.config';

let mockSource: PassThrough;
let mockDestination: PassThrough;
let mockCallback: UploadResponseCallback | undefined;
let mockOptions: UploadApiOptions | undefined;
const mockUnlink = jest.fn<Promise<void>, [string]>();
const mockWrite = jest.fn<Promise<void>, [string, Buffer, AbortSignal?]>();
const mockRead = jest.fn<Promise<Buffer>, [string]>();
const mockDelete = jest.fn<Promise<void>, [string]>();
const mockCloudDelete = jest.fn<Promise<object>, []>();
const mockExists = jest.fn<boolean, [unknown]>();
const mockUrl = jest.fn<string, []>();
const mockResource = jest.fn<Promise<object>, []>();

jest.mock('../../utils/private-file', () => ({
  privateRoot: jest.fn(),
  writePrivateFile: (...args: [string, Buffer, AbortSignal?]) =>
    mockWrite(...args),
  readPrivateFile: (key: string) => mockRead(key),
  deletePrivateFile: (key: string) => mockDelete(key),
  cleanupFailure: jest.fn(),
}));
jest.mock('cloudinary', () => ({
  v2: {
    config: jest.fn(),
    url: () => mockUrl(),
    uploader: {
      destroy: () => mockCloudDelete(),
      upload_stream: (
        options: UploadApiOptions,
        callback?: UploadResponseCallback,
      ) => {
        mockOptions = options;
        mockCallback = callback;
        return mockDestination;
      },
    },
    api: { resource: () => mockResource() },
  },
}));

const metadata = {
  filename: 'synthetic.txt',
  originalName: 'synthetic.txt',
  mimeType: 'text/plain',
  size: 1,
};
const response: UploadApiResponse = {
  public_id: 'synthetic/attachments/synthetic.txt',
  version: 1,
  signature: 'synthetic',
  width: 0,
  height: 0,
  format: 'txt',
  resource_type: 'raw',
  created_at: '2026-09-30T00:00:00Z',
  tags: [],
  pages: 1,
  bytes: 1,
  type: 'authenticated',
  etag: 'synthetic',
  placeholder: false,
  url: 'https://example.invalid/synthetic',
  secure_url: 'https://example.invalid/synthetic',
  access_mode: 'authenticated',
  original_filename: 'synthetic',
  moderation: [],
  access_control: [],
  context: {},
  metadata: {},
};

function completeUpload(...args: Parameters<UploadResponseCallback>): void {
  if (!mockCallback) throw new Error('Upload callback was not registered');
  mockCallback(...args);
}

beforeEach(() => {
  jest.resetAllMocks();
  mockSource = new PassThrough();
  mockDestination = new PassThrough();
  mockDestination.resume();
  mockCallback = undefined;
  mockOptions = undefined;
  mockUnlink.mockResolvedValue(undefined);
  mockCloudDelete.mockResolvedValue({});
  mockWrite.mockResolvedValue(undefined);
  mockRead.mockResolvedValue(Buffer.from('x'));
  mockDelete.mockResolvedValue(undefined);
  mockExists.mockReturnValue(true);
  mockUrl.mockReturnValue('https://example.invalid/signed');
  mockResource.mockResolvedValue({});
});
afterEach(() => {
  mockSource.destroy();
  mockDestination.destroy();
});

describe('Cloudinary storage promise/error contract (synthetic SDK)', () => {
  function provider(): CloudinaryStorageProvider {
    return new CloudinaryStorageProvider(
      new ConfigService({
        CLOUDINARY_CLOUD_NAME: 'synthetic',
        CLOUDINARY_API_KEY: 'synthetic',
        CLOUDINARY_API_SECRET: 'synthetic',
        CLOUDINARY_FOLDER: 'synthetic/attachments',
      }),
    );
  }

  it('returns the storage key and retains authenticated upload options', async () => {
    const upload = provider().upload(Buffer.from('x'), metadata);
    expect(mockOptions).toMatchObject({
      public_id: response.public_id,
      resource_type: 'raw',
      type: 'authenticated',
      overwrite: false,
    });
    completeUpload(undefined, response);
    await expect(upload).resolves.toBe(response.public_id);
  });

  it('normalizes a plain SDK failure into Error while retaining metadata', async () => {
    const upload = provider().upload(Buffer.from('x'), metadata);
    completeUpload({
      message: 'synthetic failure',
      name: 'SDKError',
      http_code: 503,
    });
    await expect(upload).rejects.toBeInstanceOf(Error);
    await expect(upload).rejects.toMatchObject({
      message: 'File storage unavailable',
    });
  });

  it('preserves an existing Error instance', async () => {
    const error = Object.assign(new Error('synthetic'), { http_code: 503 });
    const upload = provider().upload(Buffer.from('x'), metadata);
    completeUpload(error);
    await expect(upload).rejects.toThrow('File storage unavailable');
  });

  it('rejects a callback without a result', async () => {
    const upload = provider().upload(Buffer.from('x'), metadata);
    completeUpload();
    await expect(upload).rejects.toThrow('File storage unavailable');
  });

  it('owns best-effort cleanup at source end without changing upload success', async () => {
    mockUnlink.mockRejectedValue(new Error('synthetic cleanup failure'));
    const upload = provider().upload(Buffer.from('x'), metadata);
    expect(mockUnlink).not.toHaveBeenCalled();
    mockSource.emit('end');
    expect(mockUnlink).not.toHaveBeenCalled();
    completeUpload(undefined, response);
    await expect(upload).resolves.toBe(response.public_id);
  });

  it('retains Promise results and synchronous SDK failures as rejections', async () => {
    const storage = provider();
    const url = storage.getDownloadUrl(response.public_id);
    expect(url).toBeInstanceOf(Promise);
    await expect(url).resolves.toBe('https://example.invalid/signed');
    const error = new Error('synthetic URL failure');
    mockUrl.mockImplementation(() => {
      throw error;
    });
    await expect(storage.getDownloadUrl(response.public_id)).rejects.toBe(
      error,
    );
  });

  it('Promise ordering: settles the signed URL before a queued checkpoint', async () => {
    const trace: string[] = [];
    const settled = provider()
      .getDownloadUrl(response.public_id)
      .then((value) => {
        trace.push('fulfilled');
        return value;
      });
    queueMicrotask(() => trace.push('checkpoint'));
    await expect(settled).resolves.toBe('https://example.invalid/signed');
    expect(trace).toEqual(['fulfilled', 'checkpoint']);
  });

  it('returns false only for the existing nested 404 response', async () => {
    const storage = provider();
    await expect(storage.exists(response.public_id)).resolves.toBe(true);
    mockResource.mockRejectedValue({ error: { http_code: 404 } });
    await expect(storage.exists(response.public_id)).resolves.toBe(false);
  });

  it.each([{ error: { http_code: 503 } }, { http_code: 404 }, null])(
    'propagates other resource failures unchanged: %p',
    async (error) => {
      mockResource.mockRejectedValue(error);
      await expect(provider().exists(response.public_id)).rejects.toBe(error);
    },
  );
});

describe('Local storage promise/error contract (synthetic filesystem)', () => {
  it.each(['upload', 'url', 'exists'])(
    'Promise ordering: settles %s before a queued checkpoint',
    async (kind) => {
      const storage = new LocalDiskProvider();
      const trace: string[] = [];
      const result =
        kind === 'upload'
          ? storage.upload(Buffer.from('x'), metadata)
          : kind === 'url'
            ? storage.getDownloadUrl('synthetic.txt')
            : storage.exists('synthetic.txt');
      const settled = result.then((value: string | boolean) => {
        trace.push('fulfilled');
        return value;
      });
      queueMicrotask(() => trace.push('checkpoint'));
      await expect(settled).resolves.toBe(
        kind === 'upload'
          ? metadata.filename
          : kind === 'url'
            ? path.join(UPLOADS_ROOT, metadata.filename)
            : true,
      );
      expect(trace).toEqual(
        kind === 'url'
          ? ['fulfilled', 'checkpoint']
          : ['checkpoint', 'fulfilled'],
      );
    },
  );

  it('retains keys, basename paths, and Promise results', async () => {
    const storage = new LocalDiskProvider();
    const upload = storage.upload(Buffer.from('x'), metadata);
    const url = storage.getDownloadUrl('synthetic.txt');
    const exists = storage.exists('synthetic.txt');
    expect(upload).toBeInstanceOf(Promise);
    expect(url).toBeInstanceOf(Promise);
    expect(exists).toBeInstanceOf(Promise);
    await expect(upload).resolves.toBe(metadata.filename);
    await expect(url).resolves.toBe(path.join(UPLOADS_ROOT, metadata.filename));
    await expect(exists).resolves.toBe(true);
    expect(mockRead).toHaveBeenLastCalledWith(metadata.filename);
    await expect(
      storage.getDownloadUrl('../../synthetic.txt'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(mockWrite).toHaveBeenCalledWith(
      metadata.filename,
      Buffer.from('x'),
      undefined,
    );
  });

  it('keeps synchronous filesystem failures as Promise rejections', async () => {
    const storage = new LocalDiskProvider();
    const error = new Error('synthetic filesystem failure');
    mockRead.mockImplementation(() => {
      throw error;
    });
    await expect(storage.exists('synthetic.txt')).rejects.toBe(error);
  });

  it('keeps synchronous metadata getter failures as Promise rejections', async () => {
    const storage = new LocalDiskProvider();
    const error = new Error('synthetic metadata failure');
    const badMetadata = {
      ...metadata,
      get filename(): string {
        throw error;
      },
    };
    const upload = storage.upload(Buffer.from('x'), badMetadata);
    expect(upload).toBeInstanceOf(Promise);
    await expect(upload).rejects.toBe(error);
  });

  it('keeps synchronous path failures as Promise rejections', async () => {
    const storage = new LocalDiskProvider();
    const error = new Error('synthetic path failure');
    const basename = jest.spyOn(path, 'join').mockImplementationOnce(() => {
      throw error;
    });
    try {
      const url = storage.getDownloadUrl('synthetic.txt');
      expect(url).toBeInstanceOf(Promise);
      await expect(url).rejects.toBe(error);
    } finally {
      basename.mockRestore();
    }
  });

  it('ignores only ENOENT deletion failures', async () => {
    mockDelete.mockResolvedValue(undefined);
    await expect(
      new LocalDiskProvider().delete('synthetic.txt'),
    ).resolves.toBeUndefined();
    expect(mockDelete).toHaveBeenCalledWith('synthetic.txt');
  });

  it.each([{ code: 'EACCES' }, null])(
    'propagates other deletion failures: %p',
    async (error) => {
      mockDelete.mockRejectedValue(error);
      await expect(
        new LocalDiskProvider().delete('synthetic.txt'),
      ).rejects.toBe(error);
    },
  );
});
