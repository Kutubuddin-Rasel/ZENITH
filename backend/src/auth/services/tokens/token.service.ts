import { AuthUserRepository } from '../../repositories/abstract/auth-user.repository.abstract';
import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { AuthConfig } from '../../../config/auth.config';
import { TokenBlacklistService } from '../token-blacklist.service';
import {
  AccessTokenClaims,
  ITokenIssuer,
  ITokenRevoker,
  ITokenVerifier,
  TokenPair,
  TwoFactorSessionClaims,
} from '../../interfaces/token.interfaces';
import {
  AuthPrincipal,
  IAccountLockoutPolicy,
} from '../../interfaces/core.interfaces';
import { ACCOUNT_LOCKOUT_POLICY_TOKEN } from '../../constants/auth.tokens';
import { SessionsService } from '../../sessions.service';
import { parseDurationToSeconds } from '../core/duration.util';

const text = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 512;
const positiveInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

@Injectable()
export class TokenService
  implements ITokenIssuer, ITokenVerifier, ITokenRevoker
{
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly identityUsers: AuthUserRepository,
    private readonly tokenBlacklistService: TokenBlacklistService,
    private readonly sessions: SessionsService,
    @Inject(ACCOUNT_LOCKOUT_POLICY_TOKEN)
    private readonly lockout: IAccountLockoutPolicy,
  ) {}

  private async currentUser(userId: string) {
    try {
      const user = await this.identityUsers.findById(userId);
      if (!user) throw new NotFoundException();
      return user;
    } catch (error) {
      if (error instanceof NotFoundException)
        throw new UnauthorizedException('Invalid credential');
      throw new ServiceUnavailableException('Identity state unavailable');
    }
  }

  async issuePair(principal: AuthPrincipal): Promise<TokenPair> {
    const user = await this.currentUser(principal.id);
    if (
      !user.isActive ||
      user.passwordVersion !== principal.passwordVersion ||
      (user.organizationId ?? undefined) !==
        (principal.organizationId ?? undefined) ||
      (await this.lockout.isLocked(user.id))
    )
      throw new UnauthorizedException('Invalid credential');
    const sessionId = randomUUID();
    const tokens = await this.mintPair(user, sessionId);
    const refresh = this.jwtService.decode<AccessTokenClaims>(
      tokens.refresh_token,
    );
    await this.sessions.createSession(
      user.id,
      tokens.refresh_token,
      null,
      null,
      new Date(refresh.exp * 1000),
      sessionId,
    );
    return tokens;
  }

  private async mintPair(
    principal: AuthPrincipal,
    sessionId: string,
  ): Promise<TokenPair> {
    const payload = {
      userId: principal.id,
      email: principal.email,
      name: principal.name,
      isSuperAdmin: principal.isSuperAdmin,
      organizationId: principal.organizationId ?? undefined,
      passwordVersion: principal.passwordVersion,
      sessionId,
    };
    const cfg = this.configService.get<AuthConfig>('auth');
    const [access_token, refresh_token] = await Promise.all([
      this.jwtService.signAsync(
        { ...payload, purpose: 'access', jti: randomUUID() },
        {
          secret: this.configService.getOrThrow<string>('JWT_SECRET'),
          algorithm: 'HS256',
          expiresIn: parseDurationToSeconds(
            cfg?.jwt.accessTokenExpiry || '15m',
          ),
        },
      ),
      this.jwtService.signAsync(
        { ...payload, purpose: 'refresh', jti: randomUUID() },
        {
          secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
          algorithm: 'HS256',
          expiresIn: parseDurationToSeconds(
            cfg?.jwt.refreshTokenExpiry || '7d',
          ),
        },
      ),
    ]);
    return { access_token, refresh_token };
  }

  async issueTwoFactorSession(
    userId: string,
    email: string,
    passwordVersion: number,
  ): Promise<string> {
    const user = await this.currentUser(userId);
    if (
      !user.isActive ||
      user.passwordVersion !== passwordVersion ||
      (await this.lockout.isLocked(userId))
    )
      throw new UnauthorizedException('Invalid credential');
    const cfg = this.configService.get<AuthConfig>('auth');
    return this.jwtService.signAsync(
      {
        userId,
        email,
        purpose: '2fa_verification',
        passwordVersion: user.passwordVersion,
      },
      {
        secret: this.configService.getOrThrow<string>('JWT_SECRET'),
        algorithm: 'HS256',
        expiresIn: parseDurationToSeconds(
          cfg?.jwt.twoFactorSessionExpiry || '5m',
        ),
      },
    );
  }

  private async decode(
    token: string,
    key: 'JWT_SECRET' | 'JWT_REFRESH_SECRET',
  ): Promise<unknown> {
    try {
      return await this.jwtService.verifyAsync<Record<string, unknown>>(token, {
        secret: this.configService.getOrThrow<string>(key),
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired credential');
    }
  }

  verifyAccess(token: string): Promise<AccessTokenClaims> {
    return this.decode(token, 'JWT_SECRET').then((payload) =>
      this.validateAccessClaims(payload),
    );
  }

  verifyRefresh(token: string): Promise<AccessTokenClaims> {
    return this.decode(token, 'JWT_REFRESH_SECRET').then((payload) =>
      this.validateCurrentClaims(payload, 'refresh'),
    );
  }

  validateAccessClaims(payload: unknown): Promise<AccessTokenClaims> {
    return this.validateCurrentClaims(payload, 'access');
  }

  private claims(
    payload: unknown,
    purpose: 'access' | 'refresh',
  ): AccessTokenClaims {
    if (!payload || typeof payload !== 'object')
      throw new UnauthorizedException('Invalid credential');
    const p = payload as Record<string, unknown>;
    const now = Math.floor(Date.now() / 1000);
    if (
      p.purpose !== purpose ||
      !text(p.userId) ||
      !text(p.email) ||
      !text(p.name) ||
      typeof p.isSuperAdmin !== 'boolean' ||
      !text(p.sessionId) ||
      !text(p.jti) ||
      !positiveInteger(p.passwordVersion) ||
      !positiveInteger(p.iat) ||
      !positiveInteger(p.exp) ||
      p.iat > now ||
      p.exp <= now ||
      p.exp <= p.iat ||
      (p.organizationId !== undefined && !text(p.organizationId))
    ) {
      throw new UnauthorizedException('Invalid credential');
    }
    return p as unknown as AccessTokenClaims;
  }

  private async validateCurrentClaims(
    payload: unknown,
    purpose: 'access' | 'refresh',
  ): Promise<AccessTokenClaims> {
    const p = this.claims(payload, purpose);
    if (await this.tokenBlacklistService.isBlacklisted(p.jti))
      throw new UnauthorizedException('Invalid credential');
    const user = await this.currentUser(p.userId);
    if (
      !user.isActive ||
      user.passwordVersion !== p.passwordVersion ||
      (user.organizationId ?? undefined) !== p.organizationId ||
      (await this.lockout.isLocked(user.id))
    ) {
      throw new UnauthorizedException('Invalid credential');
    }
    let session: Awaited<ReturnType<SessionsService['findById']>>;
    try {
      session = await this.sessions.findById(p.sessionId);
    } catch {
      throw new ServiceUnavailableException('Session state unavailable');
    }
    if (
      !session ||
      session.userId !== user.id ||
      !session.expiresAt ||
      !Number.isFinite(session.expiresAt.getTime()) ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw new UnauthorizedException('Invalid credential');
    }
    return {
      ...p,
      email: user.email,
      name: user.name,
      isSuperAdmin: user.isSuperAdmin,
      organizationId: user.organizationId ?? undefined,
    };
  }

  async verifyTwoFactorSession(token: string): Promise<TwoFactorSessionClaims> {
    const payload = await this.decode(token, 'JWT_SECRET');
    if (!payload || typeof payload !== 'object')
      throw new UnauthorizedException('Invalid 2FA credential');
    const p = payload as Record<string, unknown>;
    const now = Math.floor(Date.now() / 1000);
    if (
      p.purpose !== '2fa_verification' ||
      !text(p.userId) ||
      !text(p.email) ||
      !positiveInteger(p.iat) ||
      !positiveInteger(p.exp) ||
      p.exp <= now ||
      p.iat > now ||
      !positiveInteger(p.passwordVersion)
    ) {
      throw new UnauthorizedException('Invalid 2FA credential');
    }
    const user = await this.currentUser(p.userId);
    if (
      !user.isActive ||
      user.passwordVersion !== p.passwordVersion ||
      (await this.lockout.isLocked(user.id))
    )
      throw new UnauthorizedException('Invalid 2FA credential');
    return {
      userId: p.userId,
      email: user.email,
      purpose: '2fa_verification',
      passwordVersion: p.passwordVersion,
      iat: p.iat,
      exp: p.exp,
    };
  }

  async revoke(jti: string, expiresAt: number): Promise<void> {
    if (!(await this.tokenBlacklistService.blacklistToken(jti, expiresAt)))
      throw new ServiceUnavailableException(
        'Security invalidation unavailable',
      );
  }

  isRevoked(jti: string): Promise<boolean> {
    return this.tokenBlacklistService.isBlacklisted(jti);
  }

  async refreshTokens(
    userId: string,
    refreshToken: string,
  ): Promise<TokenPair> {
    const claims = await this.verifyRefresh(refreshToken);
    if (claims.userId !== userId) throw new ForbiddenException('Access denied');
    const session = await this.sessions.findById(claims.sessionId);
    if (
      !session ||
      session.tokenHash !== this.sessions.hashToken(refreshToken)
    ) {
      await this.sessions.revokeAllSessions(userId);
      throw new ForbiddenException('Access denied');
    }
    const user = await this.currentUser(userId);
    // Never promote an old authenticated generation into the newly loaded one.
    if (
      !user.isActive ||
      user.passwordVersion !== claims.passwordVersion ||
      (user.organizationId ?? undefined) !== claims.organizationId
    )
      throw new UnauthorizedException('Invalid credential');
    const tokens = await this.mintPair(user, claims.sessionId);
    const refresh = this.jwtService.decode<AccessTokenClaims>(
      tokens.refresh_token,
    );
    if (
      !(await this.sessions.rotateToken(
        claims.sessionId,
        userId,
        refreshToken,
        tokens.refresh_token,
        new Date(refresh.exp * 1000),
      ))
    ) {
      await this.sessions.revokeAllSessions(userId);
      throw new ForbiddenException('Access denied');
    }
    return tokens;
  }
}
