import { ClsService } from 'nestjs-cls';
import { validationFailure } from './common/logging/safe-diagnostic.util';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Reflector } from '@nestjs/core';
import { ValidationPipe, ClassSerializerInterceptor } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import * as compression from 'compression';
import * as cookieParser from 'cookie-parser';
import { Request, Response } from 'express';
import * as bodyParser from 'body-parser';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { TimingInterceptor } from './common/interceptors/timing.interceptor';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

// Shared HTTP controls: production startup and whole-application E2E use this
// exact stack. Process listening, TLS, Swagger and WS Redis remain in main.
export function configureApplication(app: NestExpressApplication): void {
  const configService = app.get(ConfigService);
  const trusted = configService
    .get<string>('TRUSTED_PROXIES')
    ?.split(',')
    .map((ip) => ip.trim())
    .filter(Boolean);
  app.set('trust proxy', trusted?.length ? trusted : false);
  // Security headers - Strict CSP for API-only backend
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"], // API shouldn't serve HTML
          scriptSrc: ["'none'"], // No scripts from backend
          styleSrc: ["'none'"], // No styles from backend
          imgSrc: ["'none'"], // No images from backend
          connectSrc: ["'self'"], // Allow API calls to self
          fontSrc: ["'none'"], // No fonts from backend
          objectSrc: ["'none'"], // No plugins
          mediaSrc: ["'none'"], // No media
          frameSrc: ["'none'"], // No iframes
          formAction: ["'none'"], // No form submissions
          frameAncestors: ["'none'"], // Cannot be embedded
          baseUri: ["'none'"], // Prevent base hijacking
        },
      },
      // =========================================================================
      // HSTS (HTTP Strict Transport Security) - Phase 5 Security Remediation
      // Prevents SSL stripping attacks by forcing HTTPS for all future requests.
      //
      // WARNING: includeSubDomains affects ALL subdomains. Ensure all subdomains
      // (marketing.zenith.com, blog.zenith.com, etc.) support HTTPS before enabling.
      //
      // WARNING: preload=true is a commitment to be hardcoded into browsers.
      // Removal from the preload list takes months. Only enable in production-ready state.
      // Submit to: https://hstspreload.org after deployment is stable.
      // =========================================================================
      strictTransportSecurity: {
        maxAge: 31536000, // 1 year in seconds (365 * 24 * 60 * 60)
        includeSubDomains: true, // Apply to all subdomains
        preload: true, // Request browser preload list inclusion
      },
      crossOriginEmbedderPolicy: false, // Allow CORS
      crossOriginResourcePolicy: { policy: 'cross-origin' }, // Allow frontend access
    }),
  );

  // Gzip Compression (Brotli handled by CDN/Load Balancer in production)
  // Note: shrink-ray-current was removed due to deprecated native bindings (iltorb, node-zopfli-es)
  // that break on Node 22+. Modern CDNs (Cloudflare, AWS CloudFront) handle Brotli compression
  // at the edge, which is more efficient than application-level compression.
  // Type assertion: compression() returns Express RequestHandler
  // Note: @types/compression should be installed for proper typing

  app.use(compression());

  // Cookie Parser
  app.use(cookieParser());

  // CORS configuration - Enterprise-ready with multiple origins support
  interface AppCorsConfig {
    frontendUrl?: string;
    cors?: {
      additionalOrigins?: (string | RegExp)[];
      maxAge?: number;
    };
  }
  const appConfig = configService.get<AppCorsConfig>('app');
  const additionalOrigins: (string | RegExp)[] =
    appConfig?.cors?.additionalOrigins ?? [];
  const corsOrigins: (string | RegExp)[] = [
    appConfig?.frontendUrl || 'http://localhost:3001',
    ...additionalOrigins,
  ];

  app.enableCors({
    origin: corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
    credentials: true,
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'X-Request-ID',
      'X-CSRF-Token', // Required for CSRF protection on auth endpoints
    ],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    maxAge: appConfig?.cors?.maxAge || 86400, // 24 hours default
  });

  // IMPORTANT: Order matters! Webhook-specific parsers MUST come FIRST
  // These capture rawBody for signature verification
  app.use(
    '/api/integrations/github-app/webhook',
    bodyParser.json({
      limit: '1mb', // Webhook payloads should be small
      inflate: false,
      verify: (
        req: Request & { rawBody?: Buffer },
        _res: Response,
        buf: Buffer,
      ) => {
        req.rawBody = buf;
      },
    }),
  );

  app.use(
    '/api/integrations/github/webhook',
    bodyParser.json({
      limit: '1mb', // Webhook payloads should be small
      inflate: false,
      verify: (
        req: Request & { rawBody?: Buffer },
        _res: Response,
        buf: Buffer,
      ) => {
        req.rawBody = buf;
      },
    }),
  );

  app.use(
    '/api/integrations/slack/webhook',
    bodyParser.json({
      limit: '1mb', // Webhook payloads should be small
      inflate: false,
      verify: (
        req: Request & { rawBody?: Buffer },
        _res: Response,
        buf: Buffer,
      ) => {
        req.rawBody = buf;
      },
    }),
  );

  app.use(
    '/billing/webhook/stripe',
    bodyParser.raw({ type: 'application/json', limit: '1mb', inflate: false }),
  );

  // ==========================================================================
  // REQUEST SIZE LIMITS (DoS Prevention)
  // JSON: 10MB (allows large payloads for bulk operations)
  // URL-encoded: 10MB (form data)
  // Per OWASP guidelines and enterprise standards (Stripe: 5MB, AWS: 10MB)
  // ==========================================================================

  // Global JSON body parser for all OTHER routes (after webhook-specific ones)
  // Express middleware chain: first matching path wins
  app.use(bodyParser.json({ limit: '10mb' }));
  app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));

  // Global validation pipe

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      validationError: { target: false, value: false },
      exceptionFactory: validationFailure,
    }),
  );

  // Global serialization interceptor
  // TimingInterceptor MUST be first to capture full request duration
  app.useGlobalInterceptors(
    app.get(TimingInterceptor), // Phase 4: Request timing with Prometheus metrics
    new ClassSerializerInterceptor(app.get(Reflector)),
    new TransformInterceptor(),
  );

  // Global exception filter
  app.useGlobalFilters(new HttpExceptionFilter(app.get(ClsService)));

  // Uploads require a current resource reader; no anonymous public-asset policy is approved.
}
