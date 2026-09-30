import { INestApplication, LoggerService, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Server } from 'node:http';
import * as request from 'supertest';

import { SamlAuthModule } from '../modules/saml-auth.module';
import { AuthCoreModule } from '../modules/auth-core.module';
import { AuditModule } from '../../audit/audit.module';
import { User } from '../../users/entities/user.entity';
import { UsersService } from '../../users/users.service';
import { AuthUserRepository } from '../repositories/abstract/auth-user.repository.abstract';
import { SAMLConfig, SAMLProvider } from '../entities/saml-config.entity';
import {
  SAML_IDENTITY_PROVISIONER_TOKEN,
  SAML_STRATEGY_FACTORY_TOKEN,
  TOKEN_ISSUER_TOKEN,
} from '../constants/auth.tokens';
import {
  ISAMLIdentityProvisioner,
  ISAMLStrategyFactory,
  SAMLProfile,
} from '../interfaces/saml.interfaces';
import { SAMLAuthenticator } from '../services/strategies/saml/saml.authenticator';
import { SAMLIdentityProvisioner } from '../services/strategies/saml/saml-identity.provisioner';
import { SAMLStrategyFactory } from '../services/strategies/saml/saml-strategy.factory';
import { JwtStrategy } from '../strategies/jwt.strategy';
import { TokenBlacklistService } from '../services/token-blacklist.service';

const privateCanary = 'synthetic-private-key-B1-canary';
let user: User;
let config: SAMLConfig;
const userStore = {
  findById: jest.fn(() => Promise.resolve(user)),
  findByEmail: jest.fn((): Promise<User | null> => Promise.resolve(user)),
  create: jest.fn((seed: Partial<User>) => Object.assign(new User(), seed)),
  save: jest.fn((value: User) => Promise.resolve(value)),
};
const configStore = {
  findOne: jest.fn(() => Promise.resolve(config)),
  find: jest.fn(() => Promise.resolve([config])),
  create: jest.fn((seed: Partial<SAMLConfig>) =>
    Object.assign(new SAMLConfig(), seed),
  ),
  save: jest.fn((value: SAMLConfig) => Promise.resolve(value)),
  remove: jest.fn(() => Promise.resolve()),
  update: jest.fn(() => Promise.resolve()),
};
const issuer = { issuePair: jest.fn() };
const users = { findOneById: jest.fn(() => Promise.resolve(user)) };
const blacklist = { isBlacklisted: jest.fn(() => Promise.resolve(false)) };
const profile: SAMLProfile = {
  nameID: 'forged-subject',
  email: 'existing@example.invalid',
  firstName: 'Forged',
  lastName: 'Admin',
  groups: ['Administrators'],
  attributes: { role: 'Super-Admin', isSuperAdmin: true },
};

// Real JWT strategy/guard with synthetic users and keys; no guard override.
// Only imported I/O modules are substituted to avoid the known A3.1 harness.
@Module({
  imports: [PassportModule, JwtModule.register({ secret: 'B1-synthetic-jwt' })],
  providers: [
    JwtStrategy,
    {
      provide: ConfigService,
      useValue: new ConfigService({ JWT_SECRET: 'B1-synthetic-jwt' }),
    },
    { provide: UsersService, useValue: users },
    { provide: TokenBlacklistService, useValue: blacklist },
    { provide: AuthUserRepository, useValue: userStore },
    { provide: TOKEN_ISSUER_TOKEN, useValue: issuer },
  ],
  exports: [AuthUserRepository, TOKEN_ISSUER_TOKEN, JwtModule],
})
class FixtureAuthModule {}
@Module({})
class FixtureAuditModule {}

describe('SAML containment (registered module and bounded HTTP)', () => {
  let app: INestApplication<Server>;
  let authenticator: SAMLAuthenticator;
  let provisioner: ISAMLIdentityProvisioner;
  let factory: ISAMLStrategyFactory;
  const logs: unknown[][] = [];
  const capture = (...args: unknown[]) => {
    logs.push(args);
  };
  const logger: LoggerService = {
    log: capture,
    error: capture,
    warn: capture,
    debug: capture,
    verbose: capture,
    fatal: capture,
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [SamlAuthModule, FixtureAuthModule],
    })
      .overrideModule(AuthCoreModule)
      .useModule(FixtureAuthModule)
      .overrideModule(AuditModule)
      .useModule(FixtureAuditModule)
      .overrideProvider(getRepositoryToken(SAMLConfig))
      .useValue(configStore)
      .compile();
    app = module.createNestApplication<INestApplication<Server>>();
    app.useLogger(logger);
    await app.init();
    await app.listen(0, '127.0.0.1');
    authenticator = module.get(SAMLAuthenticator);
    provisioner = module.get<ISAMLIdentityProvisioner>(
      SAML_IDENTITY_PROVISIONER_TOKEN,
    );
    factory = module.get<ISAMLStrategyFactory>(SAML_STRATEGY_FACTORY_TOKEN);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    logs.length = 0;
    user = Object.assign(new User(), {
      id: 'user-A',
      email: profile.email,
      name: 'Original',
      organizationId: 'org-A',
      isSuperAdmin: false,
      isActive: true,
    });
    config = Object.assign(new SAMLConfig(), {
      id: 'config-B',
      name: 'Tenant B',
      provider: SAMLProvider.CUSTOM,
      organizationId: 'org-B',
      entryPoint: 'https://idp.invalid/login',
      issuer: 'https://sp.invalid',
      cert: 'synthetic-public-cert',
      privateKey: privateCanary,
      privateCert: privateCanary,
      groupMapping: { Administrators: 'Super-Admin' },
      usageCount: 0,
    });
    issuer.issuePair.mockResolvedValue({
      access_token: 'unsafe-access',
      refresh_token: 'unsafe-refresh',
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  function expectNoIdentityIO() {
    for (const method of Object.values(userStore))
      expect(method).not.toHaveBeenCalled();
    for (const method of Object.values(configStore))
      expect(method).not.toHaveBeenCalled();
    expect(issuer.issuePair).not.toHaveBeenCalled();
    expect(user).toMatchObject({
      name: 'Original',
      organizationId: 'org-A',
      isSuperAdmin: false,
      isActive: true,
    });
    expect(config.usageCount).toBe(0);
    expect(config.lastUsedAt).toBeUndefined();
    expect(JSON.stringify(logs)).not.toContain(privateCanary);
  }

  it('boots the registered SAML providers, not substituted authorization/provisioning mocks', () => {
    expect(provisioner).toBeInstanceOf(SAMLIdentityProvisioner);
    expect(factory).toBeInstanceOf(SAMLStrategyFactory);
    expect(authenticator).toBeInstanceOf(SAMLAuthenticator);
  });

  it.each([
    [
      'forged anonymous identity',
      'config-B',
      { ...profile, organizationId: 'org-B' },
    ],
    [
      'cross-organization existing email',
      'config-B',
      { ...profile, organizationId: 'org-B' },
    ],
    [
      'wrong tenant/configuration',
      'config-other',
      { ...profile, organizationId: 'org-other' },
    ],
    [
      'privileged group/admin input',
      'config-B',
      { ...profile, roles: ['Super-Admin'], isSuperAdmin: true },
    ],
    ['missing configuration', 'missing', {}],
    [
      'SAMLResponse without a verified protocol',
      'config-B',
      { SAMLResponse: 'untrusted-base64' },
    ],
  ])(
    'denies %s before lookup, writes or credentials',
    async (_case, id, body) => {
      if (_case === 'forged anonymous identity')
        userStore.findByEmail.mockResolvedValueOnce(null);
      const response = await request(app.getHttpServer())
        .post(`/auth/saml/callback/${id}`)
        .send(body)
        .expect(503);
      expect(response.text).toContain('SAML authentication is unavailable');
      expect(response.text).not.toMatch(
        /access_token|refresh_token|unsafe-access|unsafe-refresh|user-A/,
      );
      expect(response.text).not.toContain(privateCanary);
      expect(response.headers['set-cookie']).toBeUndefined();
      expectNoIdentityIO();
    },
  );

  it('does not start an IdP login or disclose configuration existence', async () => {
    const response = await request(app.getHttpServer())
      .get('/auth/saml/login/config-B')
      .expect(503);
    expect(response.headers.location).toBeUndefined();
    expectNoIdentityIO();
  });

  it('denies the active-config authenticator before I/O', async () => {
    await expect(authenticator.authenticate(profile)).rejects.toThrow(
      'SAML authentication is unavailable',
    );
    expectNoIdentityIO();
  });

  it('denies the explicit-config authenticator before I/O', async () => {
    await expect(
      authenticator.authenticateWithConfig(profile, config),
    ).rejects.toThrow('SAML authentication is unavailable');
    expectNoIdentityIO();
  });

  it('denies direct provisioning before cross-org user/role/config mutations', async () => {
    await expect(provisioner.provision(profile, config)).rejects.toThrow(
      'SAML authentication is unavailable',
    );
    expectNoIdentityIO();
  });

  it('denies strategy creation rather than leave an alternate provisioning path', () => {
    expect(() => factory.create(config)).toThrow(
      'SAML authentication is unavailable',
    );
    expectNoIdentityIO();
  });
});
