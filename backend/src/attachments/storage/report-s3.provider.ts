import { FactoryProvider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3StorageProvider } from './providers/s3-storage.provider';

export const REPORT_S3_FACTORY = Symbol('REPORT_S3_FACTORY');
export type ReportS3Factory = () => S3StorageProvider;

// Reports always use S3, independently of the attachment provider. Construct
// it only when a report needs it; local bootstrap needs no S3 configuration.
export const reportS3Provider: FactoryProvider<ReportS3Factory> = {
  provide: REPORT_S3_FACTORY,
  inject: [ConfigService],
  useFactory: (config: ConfigService): ReportS3Factory => {
    let provider: S3StorageProvider | undefined;
    return () => (provider ??= new S3StorageProvider(config));
  },
};
