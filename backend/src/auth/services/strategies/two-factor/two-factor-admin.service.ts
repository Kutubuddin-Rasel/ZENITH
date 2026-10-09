import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  AdminResetResult,
  I2FAAdminService,
  TwoFactorStatus,
} from '../../../interfaces/two-factor.interfaces';

@Injectable()
export class TwoFactorAdminService implements I2FAAdminService {
  reset(
    _targetUserId: string,
    _adminUserId: string,
    _reason?: string,
  ): Promise<AdminResetResult> {
    return Promise.reject(
      new ServiceUnavailableException(
        'Administrator 2FA reset requires approved bounded authority and required audit',
      ),
    );
  }

  getStatusFor(_userId: string): Promise<TwoFactorStatus> {
    return Promise.reject(
      new ServiceUnavailableException(
        'Administrator 2FA lookup requires approved bounded authority',
      ),
    );
  }
}
