// src/attachments/storage/providers/cloudinary-storage.provider.ts
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { Readable, Writable } from 'node:stream';
import { resolveSafeFilePath } from '../../config/path-security.config';
import { cleanupFailure } from '../../utils/private-file';
import { assertNotCancelled } from '../../services/file-content.service';
import {
  IFileStorageProvider,
  FileMetadata,
} from '../interfaces/file-storage-provider.interface';

/**
 * Cloudinary Storage Provider
 *
 * Stores files in Cloudinary for scalable, CDN-backed storage.
 *
 * SECURITY NOTE: Files are uploaded via "Secure Proxy" pattern -
 * they stream through NestJS after ClamAV/Magic Number validation.
 * Uses upload_stream to pipe validated files to cloud.
 */
@Injectable()
export class CloudinaryStorageProvider implements IFileStorageProvider {
  private readonly logger = new Logger(CloudinaryStorageProvider.name);
  private readonly folder: string;
  private readonly signedUrlExpiration: number;

  constructor(private configService: ConfigService) {
    // Configure Cloudinary
    cloudinary.config({
      cloud_name: this.configService.getOrThrow<string>(
        'CLOUDINARY_CLOUD_NAME',
      ),
      api_key: this.configService.getOrThrow<string>('CLOUDINARY_API_KEY'),
      api_secret: this.configService.getOrThrow<string>(
        'CLOUDINARY_API_SECRET',
      ),
      secure: true,
    });

    // Upload folder structure
    this.folder = this.configService.get<string>(
      'CLOUDINARY_FOLDER',
      'zenith_app/attachments',
    );

    // Signed URL expiration in seconds (default: 1 hour)
    this.signedUrlExpiration = this.configService.get<number>(
      'CLOUDINARY_SIGNED_URL_EXPIRATION',
      3600,
    );

    if (
      !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(this.folder) ||
      this.folder.length > 150
    )
      throw new Error('Invalid storage configuration');
    this.logger.log('Cloudinary storage initialized');
  }

  /**
   * Upload file to Cloudinary (Secure Proxy pattern)
   * File is already validated by ClamAV/Magic Numbers before this call
   */
  async upload(
    bytes: Buffer,
    metadata: FileMetadata,
    signal?: AbortSignal,
  ): Promise<string> {
    resolveSafeFilePath(metadata.filename);
    assertNotCancelled(signal);
    const publicId = `${this.folder}/${metadata.filename}`;
    return new Promise<string>((resolve, reject) => {
      let settled = false;
      let destination: Writable | undefined;
      const source = Readable.from([bytes]);
      const cleanup = async () => {
        try {
          await this.delete(publicId);
        } catch {
          cleanupFailure(this.logger, publicId, 'upload');
        }
      };
      const finish = (success: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        source.destroy();
        destination?.destroy();
        if (success) resolve(publicId);
        else
          void cleanup().finally(() =>
            reject(new ServiceUnavailableException('File storage unavailable')),
          );
      };
      const abort = () => finish(false);
      const timer = setTimeout(abort, 30000);
      try {
        destination = cloudinary.uploader.upload_stream(
          {
            public_id: publicId,
            resource_type: 'raw',
            type: 'authenticated',
            overwrite: false,
            timeout: 30000,
          },
          (error, result: UploadApiResponse | undefined) => {
            if (settled) {
              if (result) void cleanup();
              return;
            }
            finish(
              !error && result?.public_id === publicId && !signal?.aborted,
            );
          },
        );
      } catch {
        finish(false);
        return;
      }
      if (settled) {
        destination.destroy();
        return;
      }
      signal?.addEventListener('abort', abort, { once: true });
      destination.once('error', abort);
      source.once('error', abort);
      if (signal?.aborted) abort();
      else source.pipe(destination);
    });
  }

  read(): Promise<Buffer> {
    return Promise.reject(
      new ServiceUnavailableException('Remote attachment delivery unavailable'),
    );
  }

  /**
   * Get signed download URL (private/authenticated delivery)
   * URL expires after configured time to prevent sharing
   */
  getDownloadUrl(publicId: string): Promise<string> {
    return new Promise((resolve) => {
      this.assertAttachmentKey(publicId);
      // Determine resource type from public_id (stored in context)
      // Default to 'raw' for safety
      const resourceType = this.inferResourceType(publicId);

      const url = cloudinary.url(publicId, {
        resource_type: resourceType,
        type: 'authenticated',
        sign_url: true,
        expires_at: Math.floor(Date.now() / 1000) + this.signedUrlExpiration,
      });

      resolve(url);
    });
  }

  /**
   * Delete file from Cloudinary
   */
  private assertAttachmentKey(key: string): void {
    const prefix = `${this.folder}/`;
    if (typeof key !== 'string' || !key.startsWith(prefix))
      throw new ForbiddenException('Invalid file reference');
    resolveSafeFilePath(key.slice(prefix.length));
  }

  async delete(publicId: string): Promise<void> {
    this.assertAttachmentKey(publicId);
    const resourceType = this.inferResourceType(publicId);

    // The SDK forwards timeout although its destroy declaration omits that option.
    const options = {
      resource_type: resourceType,
      type: 'authenticated' as const,
      timeout: 30000,
    };
    await cloudinary.uploader.destroy(publicId, options);
  }

  /**
   * Check if file exists in Cloudinary
   */
  async exists(publicId: string): Promise<boolean> {
    this.assertAttachmentKey(publicId);
    try {
      const resourceType = this.inferResourceType(publicId);
      await cloudinary.api.resource(publicId, {
        resource_type: resourceType,
        type: 'authenticated',
      });
      return true;
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'error' in error &&
        typeof error.error === 'object' &&
        error.error !== null &&
        'http_code' in error.error &&
        error.error.http_code === 404
      ) {
        return false;
      }
      throw error;
    }
  }

  /**
   * Infer resource type from public_id or file extension
   */
  private inferResourceType(publicId: string): 'image' | 'video' | 'raw' {
    const ext = publicId.split('.').pop()?.toLowerCase();

    const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'];
    const videoExts = ['mp4', 'webm', 'mov', 'avi', 'mkv'];

    if (ext && imageExts.includes(ext)) {
      return 'image';
    }
    if (ext && videoExts.includes(ext)) {
      return 'video';
    }
    return 'raw';
  }
}
