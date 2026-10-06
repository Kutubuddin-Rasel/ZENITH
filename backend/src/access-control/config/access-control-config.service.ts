import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IAccessControlConfig } from '../interfaces/access-control.interfaces';

@Injectable()
export class AccessControlConfigService implements IAccessControlConfig {
  readonly isEnabled: boolean;
  readonly defaultPolicy: 'allow' | 'deny';
  readonly emergencyAccessEnabled: boolean;

  constructor(config: ConfigService) {
    this.isEnabled = this.boolean(
      config.get<unknown>('ACCESS_CONTROL_ENABLED'),
      true,
    );
    this.defaultPolicy =
      config.get<'allow' | 'deny'>('ACCESS_CONTROL_DEFAULT_POLICY') ?? 'deny';
    this.emergencyAccessEnabled = this.boolean(
      config.get<unknown>('EMERGENCY_ACCESS_ENABLED'),
      true,
    );
    if (!['allow', 'deny'].includes(this.defaultPolicy))
      throw new Error('Invalid access default policy');
  }
  private boolean(value: unknown, fallback: boolean): boolean {
    if (value === undefined) return fallback;
    if (value === true || value === 'true') return true;
    if (value === false || value === 'false') return false;
    throw new Error('Invalid access control flag');
  }
}
