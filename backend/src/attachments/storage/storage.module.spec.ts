import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { StorageModule } from './storage.module';
import { FILE_STORAGE_PROVIDER } from './interfaces/file-storage-provider.interface';
import { LocalDiskProvider } from './providers/local-disk.provider';
import { S3StorageProvider } from './providers/s3-storage.provider';
import {
  REPORT_S3_FACTORY,
  ReportS3Factory,
  reportS3Provider,
} from './report-s3.provider';
import { S3DownloadLinkAdapter } from '../../email/adapters/s3-download-link.adapter';

const s3Config = {
  AWS_S3_BUCKET: 'synthetic-reports',
  AWS_S3_REGION: 'us-east-1',
  AWS_ACCESS_KEY_ID: 'synthetic-access-key',
  AWS_SECRET_ACCESS_KEY: 'synthetic-secret-key',
};

describe('StorageModule provider selection', () => {
  let module: TestingModule | undefined;
  let environment: NodeJS.ProcessEnv;

  beforeEach(() => {
    environment = { ...process.env };
    for (const key of Object.keys(process.env)) {
      if (/^(AWS_|S3_|CLOUDINARY_|STORAGE_PROVIDER$)/.test(key)) {
        delete process.env[key];
      }
    }
  });

  afterEach(async () => {
    await module?.close();
    module = undefined;
    process.env = environment;
  });

  async function compile(values: Record<string, string>) {
    const config = new ConfigService(values);
    module = await Test.createTestingModule({
      imports: [StorageModule.forRoot()],
    })
      .overrideProvider(ConfigService)
      .useValue(config)
      .compile();
    return module;
  }

  it.each([undefined, 'local'])(
    '%s boots without any S3 or Cloudinary config',
    async (selection) => {
      const app = await compile(
        selection ? { STORAGE_PROVIDER: selection } : {},
      );
      expect(app.get<LocalDiskProvider>(FILE_STORAGE_PROVIDER)).toBeInstanceOf(
        LocalDiskProvider,
      );
      expect(() => app.get(S3StorageProvider)).toThrow();
    },
  );

  it('constructs selected S3 with synthetic config without contacting S3', async () => {
    const app = await compile({ STORAGE_PROVIDER: 's3', ...s3Config });
    expect(app.get<S3StorageProvider>(FILE_STORAGE_PROVIDER)).toBeInstanceOf(
      S3StorageProvider,
    );
  });

  it.each(Object.keys(s3Config))(
    'rejects selected S3 without %s without echoing credentials',
    async (key) => {
      const values: Record<string, string> = {
        STORAGE_PROVIDER: 's3',
        ...s3Config,
      };
      delete values[key];
      await expect(compile(values)).rejects.toThrow(key);
      await expect(compile(values)).rejects.not.toThrow(
        s3Config.AWS_SECRET_ACCESS_KEY,
      );
    },
  );

  it('rejects unknown provider selection explicitly', async () => {
    await expect(compile({ STORAGE_PROVIDER: 'unsupported' })).rejects.toThrow(
      'Unsupported storage provider',
    );
  });

  it('defers report S3 config reads and fails honestly when a report needs unconfigured S3', async () => {
    const config = new ConfigService();
    const reads = jest.spyOn(config, 'getOrThrow');
    module = await Test.createTestingModule({
      providers: [
        { provide: ConfigService, useValue: config },
        reportS3Provider,
      ],
    }).compile();
    const factory = module.get<ReportS3Factory>(REPORT_S3_FACTORY);
    const links = new S3DownloadLinkAdapter(factory);
    expect(reads).not.toHaveBeenCalled();
    await expect(
      links.createDownloadUrl('reports/synthetic.csv', 172800),
    ).rejects.toThrow('AWS_S3_BUCKET');
    // A failed construction is not cached; corrected config can recover.
    config.set('AWS_S3_BUCKET', s3Config.AWS_S3_BUCKET);
    expect(() => factory()).toThrow('AWS_S3_REGION');
  });

  it('memoizes report S3 and preserves the explicit signed-link lifetime', async () => {
    module = await Test.createTestingModule({
      providers: [
        { provide: ConfigService, useValue: new ConfigService(s3Config) },
        reportS3Provider,
      ],
    }).compile();
    const factory = module.get<ReportS3Factory>(REPORT_S3_FACTORY);
    const s3 = factory();
    expect(factory()).toBe(s3);
    const sign = jest
      .spyOn(s3, 'getDownloadUrl')
      .mockResolvedValue('https://synthetic.example.invalid/report');
    const links = new S3DownloadLinkAdapter(factory);
    await expect(
      links.createDownloadUrl('reports/synthetic.csv', 172800),
    ).resolves.toBe('https://synthetic.example.invalid/report');
    expect(sign).toHaveBeenCalledWith('reports/synthetic.csv', 172800);
  });
});
