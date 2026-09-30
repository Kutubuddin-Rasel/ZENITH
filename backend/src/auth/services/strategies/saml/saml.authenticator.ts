import { Injectable, ServiceUnavailableException } from '@nestjs/common';

import { SAMLConfig } from '../../../entities/saml-config.entity';
import {
  AuthContext,
  AuthPrincipal,
  IAuthenticator,
} from '../../../interfaces/core.interfaces';
import { SAMLProfile } from '../../../interfaces/saml.interfaces';

/** SAML login remains unavailable until D-02 / P6-13 establish trusted identity. */
@Injectable()
export class SAMLAuthenticator implements IAuthenticator<
  SAMLProfile,
  AuthPrincipal
> {
  authenticate(
    _profile: SAMLProfile,
    _ctx?: AuthContext,
  ): Promise<AuthPrincipal> {
    return Promise.reject(
      new ServiceUnavailableException('SAML authentication is unavailable'),
    );
  }

  authenticateWithConfig(
    _profile: SAMLProfile,
    _config: SAMLConfig,
  ): Promise<AuthPrincipal> {
    return Promise.reject(
      new ServiceUnavailableException('SAML authentication is unavailable'),
    );
  }

  testConfig(
    _configId: string,
  ): Promise<{ success: boolean; message: string }> {
    return Promise.reject(
      new ServiceUnavailableException('SAML configuration is unavailable'),
    );
  }
}
