import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';

import { SAMLConfig } from '../../../entities/saml-config.entity';
import {
  SAML_CONFIG_READER_TOKEN,
  SAML_STRATEGY_FACTORY_TOKEN,
} from '../../../constants/auth.tokens';
import {
  AuthContext,
  AuthPrincipal,
  IAuthenticator,
} from '../../../interfaces/core.interfaces';
import {
  ISAMLConfigReader,
  ISAMLStrategyFactory,
  SAMLProfile,
} from '../../../interfaces/saml.interfaces';

/** SAML login remains unavailable until D-02 / P6-13 establish trusted identity. */
@Injectable()
export class SAMLAuthenticator implements IAuthenticator<
  SAMLProfile,
  AuthPrincipal
> {
  constructor(
    @Inject(SAML_CONFIG_READER_TOKEN)
    private readonly configReader: ISAMLConfigReader,
    @Inject(SAML_STRATEGY_FACTORY_TOKEN)
    private readonly strategyFactory: ISAMLStrategyFactory,
  ) {}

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

  /**
   * Admin diagnostic — validates that a stored config can be turned into
   * a Passport strategy without runtime errors.
   */
  async testConfig(
    configId: string,
  ): Promise<{ success: boolean; message: string }> {
    try {
      const config = await this.configReader.getById(configId);

      if (!config.entryPoint || !config.issuer || !config.cert) {
        return {
          success: false,
          message: 'Missing required SAML configuration',
        };
      }

      this.strategyFactory.create(config);
      return { success: true, message: 'SAML configuration is valid' };
    } catch (error: unknown) {
      return {
        success: false,
        message: `Configuration error: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      };
    }
  }
}
