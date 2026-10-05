import { Inject, Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { TOKEN_VERIFIER_TOKEN } from '../constants/auth.tokens';
import { ITokenVerifier } from '../interfaces/token.interfaces';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    cfg: ConfigService,
    @Inject(TOKEN_VERIFIER_TOKEN) private readonly verifier: ITokenVerifier,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: cfg.getOrThrow<string>('JWT_SECRET'),
      algorithms: ['HS256'],
    });
  }
  async validate(payload: unknown) {
    const user = await this.verifier.validateAccessClaims(payload);
    return { ...user, id: user.userId };
  }
}
