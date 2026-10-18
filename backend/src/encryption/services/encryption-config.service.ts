import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EncryptionAlgorithmSpec,
  EncryptionConfig,
  EncryptionKeyState,
} from '../config/encryption-config';

/**
 * Single source of truth for AES-GCM parameters, master-key material,
 * and the retired-keys map. The ONLY service in the encryption module
 * that owns mutable cryptographic state — everyone else treats this
 * contract as read-only, except `KeyRotationService` which invokes the
 * dedicated `rotateMasterKey()` mutator.
 */
@Injectable()
export class EncryptionConfigService extends EncryptionConfig {
  private readonly logger = new Logger(EncryptionConfigService.name);

  readonly spec: EncryptionAlgorithmSpec = {
    algorithm: 'aes-256-gcm',
    keyLength: 32,
    ivLength: 16,
    tagLength: 16,
    hkdfSalt: Buffer.from('zenith-project-management-v1', 'utf8'),
    aad: Buffer.from('zenith-pm', 'utf8'),
  };

  private masterKey: Buffer | undefined;
  private currentKeyVersion: number;
  private readonly retiredKeys: Map<number, Buffer> = new Map();
  private readonly masterKeyPersisted: boolean;

  constructor(private readonly configService: ConfigService) {
    super();
    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production';

    const masterKeyString = this.configService.get<string>(
      'ENCRYPTION_MASTER_KEY',
    );
    this.masterKeyPersisted = !!masterKeyString;

    const configuredVersion = this.configService.get<unknown>(
      'ENCRYPTION_KEY_VERSION',
    );
    this.currentKeyVersion =
      configuredVersion === undefined || configuredVersion === null
        ? 1
        : Number(configuredVersion);
    if (
      (configuredVersion !== undefined &&
        configuredVersion !== null &&
        typeof configuredVersion !== 'string' &&
        typeof configuredVersion !== 'number') ||
      (typeof configuredVersion === 'string' &&
        !/^[1-9]\d*$/.test(configuredVersion)) ||
      !Number.isSafeInteger(this.currentKeyVersion) ||
      this.currentKeyVersion < 1
    ) {
      throw new Error('ENCRYPTION_KEY_VERSION must be a positive safe integer');
    }
    if (!masterKeyString) {
      if (isProduction)
        throw new Error('ENCRYPTION_MASTER_KEY is required in production');
      this.logger.warn(
        'Master-key cryptographic operations unavailable: ENCRYPTION_MASTER_KEY is not configured',
      );
    } else {
      if (
        typeof masterKeyString !== 'string' ||
        !/^[a-fA-F0-9]{64}$/.test(masterKeyString)
      )
        throw new Error(
          'ENCRYPTION_MASTER_KEY must be 64 hexadecimal characters',
        );
      this.masterKey = Buffer.from(masterKeyString, 'hex');
    }

    const retiredKeysString = this.configService.get<string>(
      'ENCRYPTION_RETIRED_KEYS',
    );
    if (retiredKeysString) {
      this.loadRetiredKeys(retiredKeysString);
    }
  }

  getMasterKey(): Buffer {
    if (!this.masterKey)
      throw new Error('Master-key cryptographic operations unavailable');
    return this.masterKey;
  }

  getCurrentKeyVersion(): number {
    return this.currentKeyVersion;
  }

  getRetiredKey(version: number): Buffer | undefined {
    return this.retiredKeys.get(version);
  }

  getRetiredKeyVersions(): readonly number[] {
    return Array.from(this.retiredKeys.keys()).sort((a, b) => b - a);
  }

  getKeyState(): EncryptionKeyState {
    return {
      masterKey: this.getMasterKey(),
      currentKeyVersion: this.currentKeyVersion,
      retiredKeyVersions: this.getRetiredKeyVersions(),
    };
  }

  isMasterKeyPersisted(): boolean {
    return this.masterKeyPersisted;
  }

  rotateMasterKey(newMasterKey: Buffer): {
    oldKeyVersion: number;
    newKeyVersion: number;
  } {
    if (newMasterKey.length !== this.spec.keyLength) {
      throw new Error(
        `New master key must be ${this.spec.keyLength} bytes (got ${newMasterKey.length})`,
      );
    }

    const oldKeyVersion = this.currentKeyVersion;
    const newKeyVersion = oldKeyVersion + 1;

    this.retiredKeys.set(oldKeyVersion, this.getMasterKey());
    this.masterKey = newMasterKey;
    this.currentKeyVersion = newKeyVersion;

    return { oldKeyVersion, newKeyVersion };
  }

  private loadRetiredKeys(retiredKeysString: string): void {
    if (typeof retiredKeysString !== 'string')
      throw new Error('Invalid ENCRYPTION_RETIRED_KEYS configuration');
    for (const pair of retiredKeysString.split(',')) {
      const match = /^([1-9]\d*):([a-fA-F0-9]{64})$/.exec(pair.trim());
      if (!match)
        throw new Error('Invalid ENCRYPTION_RETIRED_KEYS configuration');
      const version = Number(match[1]);
      if (
        !Number.isSafeInteger(version) ||
        version === this.currentKeyVersion ||
        this.retiredKeys.has(version)
      )
        throw new Error('Ambiguous ENCRYPTION_RETIRED_KEYS version');
      this.retiredKeys.set(version, Buffer.from(match[2], 'hex'));
    }
  }
}
