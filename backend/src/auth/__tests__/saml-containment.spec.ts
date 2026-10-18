import { INestApplication, LoggerService, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Server } from 'node:http';
import * as request from 'supertest';

import { SamlAuthModule } from '../modules/saml-auth.module';
import { User } from '../../users/entities/user.entity';
import { UsersService } from '../../users/users.service';
import { AuthUserRepository } from '../repositories/abstract/auth-user.repository.abstract';
import { SAMLConfig, SAMLProvider } from '../entities/saml-config.entity';
import {
  SAML_CONFIG_READER_TOKEN,
  SAML_CONFIG_WRITER_TOKEN,
  SAML_IDENTITY_PROVISIONER_TOKEN,
  SAML_STRATEGY_FACTORY_TOKEN,
  TOKEN_ISSUER_TOKEN,
  TOKEN_VERIFIER_TOKEN,
  ACCOUNT_LOCKOUT_POLICY_TOKEN,
} from '../constants/auth.tokens';
import {
  ISAMLIdentityProvisioner,
  ISAMLStrategyFactory,
  SAMLProfile,
} from '../interfaces/saml.interfaces';
import { SAMLConfigService } from '../services/strategies/saml/saml-config.service';
import { SAMLAuthenticator } from '../services/strategies/saml/saml.authenticator';
import { SAMLIdentityProvisioner } from '../services/strategies/saml/saml-identity.provisioner';
import { SAMLStrategyFactory } from '../services/strategies/saml/saml-strategy.factory';
import { JwtStrategy } from '../strategies/jwt.strategy';
import { TokenBlacklistService } from '../services/token-blacklist.service';
import { TokenService } from '../services/tokens/token.service';
import { SessionsService } from '../sessions.service';
import { UserSessionRepository } from '../repositories/abstract/user-session.repository.abstract';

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
// SAML providers are real; Users/blacklist I/O uses fixtures. This is not
// database isolation or full-AppModule evidence.
@Module({
  imports: [PassportModule, JwtModule.register({ secret: 'B1-synthetic-jwt' })],
  providers: [
    JwtStrategy,
    TokenService,
    SessionsService,
    { provide: TOKEN_VERIFIER_TOKEN, useExisting: TokenService },
    {
      provide: ACCOUNT_LOCKOUT_POLICY_TOKEN,
      useValue: { isLocked: () => Promise.resolve(false) },
    },
    {
      provide: UserSessionRepository,
      useValue: {
        findById: () =>
          Promise.resolve({
            id: 'B1-session',
            userId: user.id,
            expiresAt: new Date(Date.now() + 3600000),
          }),
      },
    },
    {
      provide: ConfigService,
      useValue: new ConfigService({ JWT_SECRET: 'B1-synthetic-jwt' }),
    },
    { provide: UsersService, useValue: users },
    { provide: TokenBlacklistService, useValue: blacklist },
    {
      provide: AuthUserRepository,
      useValue: { ...userStore, findById: users.findOneById },
    },
    { provide: TOKEN_ISSUER_TOKEN, useValue: issuer },
  ],
  exports: [AuthUserRepository, TOKEN_ISSUER_TOKEN, JwtModule],
})
class FixtureAuthModule {}

describe('SAML containment (registered module and bounded HTTP)', () => {
  let app: INestApplication<Server>;
  let jwt: JwtService;
  let configService: SAMLConfigService;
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
    }).compile();
    app = module.createNestApplication<INestApplication<Server>>();
    app.useLogger(logger);
    await app.init();
    await app.listen(0, '127.0.0.1');
    jwt = module.get(JwtService);
    configService = module.get(SAMLConfigService);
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
      passwordVersion: 1,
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

  it('boots the standalone production SAML module and its exported bindings without I/O fixtures', async () => {
    const module = await Test.createTestingModule({
      imports: [SamlAuthModule],
    }).compile();
    try {
      await module.init();
      expect(module.get(SAML_CONFIG_READER_TOKEN)).toBe(
        module.get(SAMLConfigService),
      );
      expect(module.get(SAML_CONFIG_WRITER_TOKEN)).toBe(
        module.get(SAMLConfigService),
      );
      expect(module.get(SAML_IDENTITY_PROVISIONER_TOKEN)).toBe(
        module.get(SAMLIdentityProvisioner),
      );
      expect(module.get(SAML_STRATEGY_FACTORY_TOKEN)).toBe(
        module.get(SAMLStrategyFactory),
      );
    } finally {
      await module.close();
    }
  });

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

  const configRoutes = [
    ['get', '/auth/saml/configs'],
    ['get', '/auth/saml/configs/config-B'],
    ['get', '/auth/saml/configs/missing'],
    ['get', '/auth/saml/configs/config-B/metadata'],
    ['get', '/auth/saml/active-config'],
    ['post', '/auth/saml/configs'],
    ['put', '/auth/saml/configs/config-B'],
    ['delete', '/auth/saml/configs/config-B'],
    ['post', '/auth/saml/configs/config-B/activate'],
    ['post', '/auth/saml/configs/test'],
  ] as const;

  function configRequest(
    method: (typeof configRoutes)[number][0],
    path: string,
  ) {
    return request(app.getHttpServer())[method](path).send({
      configId: 'config-B',
      organizationId: 'org-B',
      privateKey: privateCanary,
      name: 'Untrusted config',
      provider: SAMLProvider.CUSTOM,
      issuer: 'https://sp.invalid',
      entryPoint: 'https://idp.invalid',
      cert: 'synthetic-public-cert',
    });
  }

  it.each(configRoutes)(
    'rejects anonymous config %s %s without reads or writes',
    async (method, path) => {
      const response = await configRequest(method, path).expect(401);
      expect(response.text).not.toContain(privateCanary);
      expectNoIdentityIO();
    },
  );

  it.each([
    ['authenticated non-member', undefined, false],
    ['ordinary member without configuration privilege', 'org-A', false],
    ['own-organization administrative user', 'org-B', true],
    ['wrong-tenant administrative user', 'org-A', true],
  ])(
    'keeps configuration unavailable for %s without exposure or lazy writes',
    async (_role, organizationId, isSuperAdmin) => {
      user.organizationId = organizationId;
      user.isSuperAdmin = isSuperAdmin;
      const before = structuredClone(user);
      const token = jwt.sign(
        {
          userId: user.id,
          name: user.name,
          purpose: 'access',
          sessionId: 'B1-session',
          email: user.email,
          organizationId,
          isSuperAdmin,
          jti: 'B1-fixture-access',
          passwordVersion: 1,
        },
        { expiresIn: 900 },
      );
      for (const [method, path] of configRoutes) {
        const response = await configRequest(method, path)
          .set('Authorization', `Bearer ${token}`)
          .expect(503);
        expect(response.text).toContain('SAML configuration is unavailable');
        expect(response.text).not.toMatch(
          /privateKey|privateCert|organizationId|Tenant B|synthetic-public-cert|access_token|refresh_token/,
        );
        expect(response.text).not.toContain(privateCanary);
        expect(response.headers['set-cookie']).toBeUndefined();
      }
      expect(Object.fromEntries(Object.entries(user))).toEqual(before);
      for (const method of Object.values(configStore))
        expect(method).not.toHaveBeenCalled();
      for (const method of Object.values(userStore))
        expect(method).not.toHaveBeenCalled();
      expect(issuer.issuePair).not.toHaveBeenCalled();
      expect(JSON.stringify(logs)).not.toContain(privateCanary);
      expect(users.findOneById).toHaveBeenCalled();
      expect(blacklist.isBlacklisted).toHaveBeenCalled();
    },
  );

  it('rejects invalid JWTs rather than reach configuration', async () => {
    await configRequest('get', '/auth/saml/configs/config-B')
      .set('Authorization', 'Bearer forged')
      .expect(401);
    expectNoIdentityIO();
  });

  it('denies every exported configuration capability before repository I/O', async () => {
    const operations = [
      () => configService.getById('config-B'),
      () => configService.list(),
      () => configService.getActive(),
      () => configService.createOrUpdate(null, config, 'user-A'),
      () => configService.createOrUpdate('config-B', config, 'user-A'),
      () => configService.delete('config-B'),
      () => configService.activate('config-B'),
      () => authenticator.testConfig('config-B'),
    ];
    for (const operation of operations) {
      await expect(operation()).rejects.toThrow(
        'SAML configuration is unavailable',
      );
    }
    expect(() => configService.generateMetadata(config)).toThrow(
      'SAML configuration is unavailable',
    );
    expectNoIdentityIO();
  });
});
