import { Module } from '@nestjs/common';
import { SAMLConfigService } from '../services/strategies/saml/saml-config.service';
import { SAMLIdentityProvisioner } from '../services/strategies/saml/saml-identity.provisioner';
import { SAMLStrategyFactory } from '../services/strategies/saml/saml-strategy.factory';
import { SAMLAuthenticator } from '../services/strategies/saml/saml.authenticator';
import { SAMLController } from '../controllers/saml.controller';

import {
  SAML_CONFIG_READER_TOKEN,
  SAML_CONFIG_WRITER_TOKEN,
  SAML_IDENTITY_PROVISIONER_TOKEN,
  SAML_STRATEGY_FACTORY_TOKEN,
} from '../constants/auth.tokens';

/**
 * P0-B1 containment: retain the SAML routes and exported tokens with explicit
 * unavailable behavior. No persistence, provisioning, IdP or token-issuer
 * dependency is registered by this module while the capability is disabled.
 */
@Module({
  providers: [
    SAMLConfigService,
    { provide: SAML_CONFIG_READER_TOKEN, useExisting: SAMLConfigService },
    { provide: SAML_CONFIG_WRITER_TOKEN, useExisting: SAMLConfigService },
    SAMLIdentityProvisioner,
    {
      provide: SAML_IDENTITY_PROVISIONER_TOKEN,
      useExisting: SAMLIdentityProvisioner,
    },
    SAMLStrategyFactory,
    { provide: SAML_STRATEGY_FACTORY_TOKEN, useExisting: SAMLStrategyFactory },
    SAMLAuthenticator,
  ],
  controllers: [SAMLController],
  exports: [
    SAML_CONFIG_READER_TOKEN,
    SAML_CONFIG_WRITER_TOKEN,
    SAML_IDENTITY_PROVISIONER_TOKEN,
    SAML_STRATEGY_FACTORY_TOKEN,
  ],
})
export class SamlAuthModule {}
