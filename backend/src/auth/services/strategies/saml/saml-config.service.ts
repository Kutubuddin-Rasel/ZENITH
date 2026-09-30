import { Injectable, ServiceUnavailableException } from '@nestjs/common';

import { SAMLConfig } from '../../../entities/saml-config.entity';
import {
  ISAMLConfigReader,
  ISAMLConfigWriter,
  SAMLConfigInput,
} from '../../../interfaces/saml.interfaces';

/**
 * Fail-closed configuration containment: the existing contracts cannot prove
 * actor/tenant authorization. No reads, lazy creation, activation or secret
 * serialization until scoped access and protected responses are established.
 */
@Injectable()
export class SAMLConfigService implements ISAMLConfigReader, ISAMLConfigWriter {
  getById(_configId: string): Promise<SAMLConfig> {
    return Promise.reject(
      new ServiceUnavailableException('SAML configuration is unavailable'),
    );
  }

  list(): Promise<SAMLConfig[]> {
    return Promise.reject(
      new ServiceUnavailableException('SAML configuration is unavailable'),
    );
  }

  getActive(): Promise<SAMLConfig | null> {
    return Promise.reject(
      new ServiceUnavailableException('SAML configuration is unavailable'),
    );
  }

  createOrUpdate(
    _configId: string | null,
    _input: SAMLConfigInput,
    _createdById: string,
  ): Promise<SAMLConfig> {
    return Promise.reject(
      new ServiceUnavailableException('SAML configuration is unavailable'),
    );
  }

  delete(_configId: string): Promise<void> {
    return Promise.reject(
      new ServiceUnavailableException('SAML configuration is unavailable'),
    );
  }

  activate(_configId: string): Promise<SAMLConfig> {
    return Promise.reject(
      new ServiceUnavailableException('SAML configuration is unavailable'),
    );
  }

  generateMetadata(_config: SAMLConfig): never {
    throw new ServiceUnavailableException('SAML configuration is unavailable');
  }
}
