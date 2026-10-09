import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from './token.service';
import { AuthUserRepository } from '../../repositories/abstract/auth-user.repository.abstract';
import { TokenBlacklistService } from '../token-blacklist.service';
import { SessionsService } from '../../sessions.service';
import { UserSessionRepository } from '../../repositories/abstract/user-session.repository.abstract';
import { ACCOUNT_LOCKOUT_POLICY_TOKEN } from '../../constants/auth.tokens';
import { UserSession } from '../../entities/user-session.entity';
import { User } from '../../../users/entities/user.entity';

// Real JWT cryptography/current validator; only persistence and Redis I/O fixtures.
describe('Current access credential contract', () => {
  const jwt = new JwtService({ secret: 'b2-access' });
  const user = Object.assign(new User(), {
    id: 'user-a',
    email: 'a@example.invalid',
    name: 'A',
    isActive: true,
    isSuperAdmin: false,
    organizationId: 'org-a',
    passwordVersion: 3,
  });
  let service: TokenService;
  let session: UserSession;
  const blacklist = { isBlacklisted: jest.fn(), blacklistToken: jest.fn() };
  const lock = { isLocked: jest.fn() };
  const repo = {
    create: (seed: Partial<UserSession>) =>
      Object.assign(new UserSession(), seed),
    save: jest.fn((row: UserSession) => {
      session = row;
      return Promise.resolve(row);
    }),
    findById: jest.fn(() => Promise.resolve(session)),
    rotateTokenHash: jest.fn(() => Promise.resolve(true)),
    deleteAllForUser: jest.fn(() => Promise.resolve(1)),
  };
  beforeEach(async () => {
    jest.clearAllMocks();
    user.isActive = true;
    user.passwordVersion = 3;
    user.organizationId = 'org-a';
    blacklist.isBlacklisted.mockResolvedValue(false);
    blacklist.blacklistToken.mockResolvedValue(true);
    lock.isLocked.mockResolvedValue(false);
    session = Object.assign(new UserSession(), {
      id: 'session-a',
      userId: user.id,
      expiresAt: new Date(Date.now() + 86400000),
    });
    const module = await Test.createTestingModule({
      providers: [
        TokenService,
        SessionsService,
        { provide: JwtService, useValue: jwt },
        {
          provide: ConfigService,
          useValue: new ConfigService({
            JWT_SECRET: 'b2-access',
            JWT_REFRESH_SECRET: 'b2-refresh',
          }),
        },
        {
          provide: AuthUserRepository,
          useValue: {
            findById: () => Promise.resolve(user),
            update: jest.fn(),
          },
        },
        { provide: TokenBlacklistService, useValue: blacklist },
        { provide: UserSessionRepository, useValue: repo },
        { provide: ACCOUNT_LOCKOUT_POLICY_TOKEN, useValue: lock },
      ],
    }).compile();
    service = module.get(TokenService);
  });
  async function issued() {
    return service.issuePair(user);
  }
  it('issues purpose-isolated session-bound credentials and returns current access identity', async () => {
    const pair = await issued();
    const access = jwt.decode<Record<string, unknown>>(pair.access_token);
    const refresh = jwt.decode<Record<string, unknown>>(pair.refresh_token);
    expect(access).toMatchObject({
      purpose: 'access',
      sessionId: session.id,
      passwordVersion: 3,
    });
    expect(refresh).toMatchObject({
      purpose: 'refresh',
      sessionId: session.id,
    });
    expect(access.jti).not.toBe(refresh.jti);
    expect(await service.verifyAccess(pair.access_token)).toMatchObject({
      userId: user.id,
      sessionId: session.id,
      exp: expect.any(Number) as unknown,
    });
  });
  it.each([
    'refresh',
    '2fa_verification',
    'verification',
    'password_reset',
    'other',
    undefined,
  ])('rejects signed %s purpose at access validation', async (purpose) => {
    const pair = await issued();
    const claims = jwt.decode<Record<string, unknown>>(pair.access_token);
    const token = jwt.sign({ ...claims, purpose });
    await expect(service.verifyAccess(token)).rejects.toThrow();
  });
  it.each(['sessionId', 'passwordVersion', 'jti', 'iat', 'exp', 'userId'])(
    'rejects obsolete credential missing %s',
    async (field) => {
      const claims = jwt.decode<Record<string, unknown>>(
        (await issued()).access_token,
      );
      delete claims[field];
      const token = jwt.sign(claims, { noTimestamp: field === 'iat' });
      await expect(service.verifyAccess(token)).rejects.toThrow();
    },
  );
  it.each([
    'foreign',
    'expired',
    'revoked',
    'locked',
    'password-changed',
    'organization-changed',
    'inactive',
  ])('rejects %s current state', async (state) => {
    const token = (await issued()).access_token;
    if (state === 'foreign') session.userId = 'other';
    if (state === 'expired') session.expiresAt = new Date(0);
    if (state === 'revoked') blacklist.isBlacklisted.mockResolvedValue(true);
    if (state === 'locked') lock.isLocked.mockResolvedValue(true);
    if (state === 'password-changed') user.passwordVersion++;
    if (state === 'organization-changed') user.organizationId = 'org-b';
    if (state === 'inactive') user.isActive = false;
    await expect(service.verifyAccess(token)).rejects.toThrow();
  });
  it('does not return successful revocation when the write returns false', async () => {
    blacklist.blacklistToken.mockResolvedValue(false);
    await expect(
      service.revoke('jti-a', Math.floor(Date.now() / 1000) + 100),
    ).rejects.toThrow();
  });
  it('does not turn authoritative revocation read failure into admission', async () => {
    const token = (await issued()).access_token;
    blacklist.isBlacklisted.mockRejectedValue(
      new Error('synthetic Redis failure'),
    );
    await expect(service.verifyAccess(token)).rejects.toThrow();
  });
  it('does not upgrade an already authenticated principal after password change', async () => {
    const authenticated = { ...user };
    user.passwordVersion++;
    await expect(service.issuePair(authenticated)).rejects.toThrow();
  });
  it('does not upgrade a refresh validated before a concurrent password change', async () => {
    const pair = await issued();
    repo.findById.mockImplementationOnce(() => {
      // Password change preserves the current Auth row but invalidates its generation.
      user.passwordVersion++;
      return Promise.resolve(session);
    });
    await expect(
      service.refreshTokens(user.id, pair.refresh_token),
    ).rejects.toThrow();
  });
  it('does not upgrade the password-authenticated generation when issuing pending 2FA', async () => {
    const generation = user.passwordVersion;
    user.passwordVersion++;
    await expect(
      service.issueTwoFactorSession(user.id, user.email, generation),
    ).rejects.toThrow();
  });
  it('retains the authenticated generation across pending 2FA verification', async () => {
    const pending = await service.issueTwoFactorSession(
      user.id,
      user.email,
      user.passwordVersion,
    );
    expect(await service.verifyTwoFactorSession(pending)).toMatchObject({
      userId: user.id,
      passwordVersion: 3,
    });
    user.passwordVersion++;
    await expect(service.verifyTwoFactorSession(pending)).rejects.toThrow();
  });
});
