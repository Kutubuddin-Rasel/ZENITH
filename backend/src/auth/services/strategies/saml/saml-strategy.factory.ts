import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { Strategy } from '@node-saml/passport-saml';

import { SAMLConfig } from '../../../entities/saml-config.entity';
import { ISAMLStrategyFactory } from '../../../interfaces/saml.interfaces';

/** No alternate Passport provisioning path may bypass SAML containment. */
@Injectable()
export class SAMLStrategyFactory implements ISAMLStrategyFactory {
  create(_config: SAMLConfig): Strategy {
    throw new ServiceUnavailableException('SAML authentication is unavailable');
  }
}
