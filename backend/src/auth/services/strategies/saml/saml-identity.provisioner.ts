import { Injectable, ServiceUnavailableException } from '@nestjs/common';

import { SAMLConfig } from '../../../entities/saml-config.entity';
import { AuthPrincipal } from '../../../interfaces/core.interfaces';
import {
  ISAMLIdentityProvisioner,
  SAMLProfile,
} from '../../../interfaces/saml.interfaces';

/** SAML provisioning is contained until D-02 / P6-13 establish trusted identity. */
@Injectable()
export class SAMLIdentityProvisioner implements ISAMLIdentityProvisioner {
  provision(
    _profile: SAMLProfile,
    _config: SAMLConfig,
  ): Promise<AuthPrincipal> {
    return Promise.reject(
      new ServiceUnavailableException('SAML authentication is unavailable'),
    );
  }
}
