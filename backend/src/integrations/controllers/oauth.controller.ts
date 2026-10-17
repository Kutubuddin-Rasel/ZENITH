import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { Public } from '../../auth/decorators/public.decorator';
import { OAuthService } from '../services/oauth.service';
import { InboundCallbackService } from '../services/inbound-callback.service';
import {
  CALLBACK_COOKIE,
  CALLBACK_COOKIE_PATH,
} from '../services/callback-state.service';

interface CallbackRequest {
  headers: { authorization?: string };
  cookies?: Record<string, unknown>;
  query: Record<string, unknown>;
}

@Controller('api/integrations/oauth')
export class OAuthController {
  constructor(
    private readonly oauth: OAuthService,
    private readonly callbacks: InboundCallbackService,
    private readonly config: ConfigService,
  ) {}

  private token(req: CallbackRequest): string | undefined {
    return req.headers.authorization?.replace(/^Bearer\s+/i, '');
  }

  private query(req: CallbackRequest, allowed: string[]): void {
    if (Object.keys(req.query).some((key) => !allowed.includes(key)))
      throw new BadRequestException('Unsupported callback parameter');
  }

  @Get(':type/authorize')
  @UseGuards(JwtAuthGuard)
  async initiateOAuth(
    @Param('type') type: string,
    @Req() req: CallbackRequest,
    @Res() res: Response,
  ) {
    this.query(req, []);
    const issued = await this.callbacks.initiateOAuth(
      this.oauth.resolveType(type),
      this.token(req) || '',
    );
    res.cookie(CALLBACK_COOKIE, issued.browserProof, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.get<string>('NODE_ENV') === 'production',
      path: CALLBACK_COOKIE_PATH,
      maxAge: Math.max(0, issued.expiresAt - Date.now()),
    });
    return res.redirect(issued.authorizeUrl);
  }

  @Public()
  @Get(':type/callback')
  async handleOAuthCallback(
    @Param('type') type: string,
    @Query('code') code: unknown,
    @Query('state') state: unknown,
    @Req() req: CallbackRequest,
    @Res() res: Response,
    @Query('error') error?: unknown,
  ) {
    this.query(req, ['code', 'state', 'error', 'error_description']);
    if (error !== undefined && typeof error !== 'string')
      throw new BadRequestException('Invalid callback error');
    const abort = new AbortController();
    res.once('close', () => {
      if (!res.writableFinished) abort.abort();
    });
    let redirect: string;
    try {
      redirect = await this.callbacks.completeOAuth(
        this.oauth.resolveType(type),
        state,
        req.cookies?.[CALLBACK_COOKIE],
        code,
        error,
        abort.signal,
        this.token(req),
      );
    } finally {
      if (!res.headersSent && !res.destroyed)
        res.clearCookie(CALLBACK_COOKIE, { path: CALLBACK_COOKIE_PATH });
    }
    return res.redirect(redirect);
  }

  @Get(':type/test-config')
  @UseGuards(JwtAuthGuard)
  testOAuthConfig(@Param('type') value: string) {
    const type = this.oauth.resolveType(value);
    try {
      const config = this.oauth.getOAuthConfig(type);
      return {
        type,
        configured: !!(config.clientId && config.clientSecret),
        hasClientId: !!config.clientId,
        hasClientSecret: !!config.clientSecret,
        redirectUri: config.redirectUri,
        authorizeUrl: config.authorizeUrl,
        scopes: config.scopes,
      };
    } catch {
      return {
        type,
        configured: false,
        error: 'OAuth configuration unavailable',
      };
    }
  }
}
