import { Injectable } from '@nestjs/common';
import {
  IFileStorageProvider,
  FileMetadata,
} from '../interfaces/file-storage-provider.interface';
import { resolveSafeFilePath } from '../../config/path-security.config';
import {
  privateRoot,
  readPrivateFile,
  writePrivateFile,
  deletePrivateFile,
} from '../../utils/private-file';

@Injectable()
export class LocalDiskProvider implements IFileStorageProvider {
  constructor() {
    privateRoot();
  }
  async upload(
    bytes: Buffer,
    metadata: FileMetadata,
    signal?: AbortSignal,
  ): Promise<string> {
    await writePrivateFile(metadata.filename, bytes, signal);
    return metadata.filename;
  }
  async read(key: string, signal?: AbortSignal): Promise<Buffer> {
    return readPrivateFile(key, signal);
  }
  getDownloadUrl(key: string): Promise<string> {
    return new Promise((resolve) => resolve(resolveSafeFilePath(key)));
  }
  async delete(key: string): Promise<void> {
    await deletePrivateFile(key);
  }
  async exists(key: string): Promise<boolean> {
    try {
      await readPrivateFile(key);
      return true;
    } catch (error) {
      if (error instanceof Error && error.name === 'NotFoundException')
        return false;
      throw error;
    }
  }
}
