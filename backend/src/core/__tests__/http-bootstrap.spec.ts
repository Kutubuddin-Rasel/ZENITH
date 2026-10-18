import { TenantRepositoryFactory } from '../tenant';
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Req,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Exclude, Type } from 'class-transformer';
import { IsInt } from 'class-validator';
import { Request } from 'express';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { configureApplication } from '../../configure-application';
import { TimingInterceptor } from '../../common/interceptors/timing.interceptor';
import { HTTP_METRICS_RECORDER_TOKEN } from '../../common/constants/metrics.tokens';
import { ClsModule } from 'nestjs-cls';

class Input {
  @Type(() => Number)
  @IsInt()
  value: number;
}
class Output {
  value = 'visible';
  @Exclude()
  secret = 'synthetic-bootstrap-canary';
}
@Controller()
class ProbeController {
  @Post('input')
  input(@Body() body: Input) {
    return { value: body.value, type: typeof body.value };
  }
  @Get('output')
  output() {
    return new Output();
  }
  @Get('denied')
  denied() {
    throw new ForbiddenException('Synthetic denial');
  }
  @Get('cookies')
  cookies(@Req() req: Request) {
    return {
      parsed:
        (req.cookies as Record<string, string>).probe === 'synthetic-cookie',
    };
  }
  @Post('api/integrations/github/webhook')
  webhook(@Req() req: Request & { rawBody?: Buffer }) {
    return { raw: req.rawBody?.toString('utf8') };
  }
}

describe('shared production/E2E HTTP controls (bounded module)', () => {
  let app: NestExpressApplication;
  const metrics = jest.fn();
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        ClsModule.forRoot({ global: true }),
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          load: [() => ({ app: { frontendUrl: 'http://localhost:3001' } })],
        }),
      ],
      controllers: [ProbeController],
      providers: [
        {
          provide: TenantRepositoryFactory,
          useValue: { create: (repository: unknown) => repository },
        },
        TimingInterceptor,
        {
          provide: HTTP_METRICS_RECORDER_TOKEN,
          useValue: { recordHttpRequest: metrics },
        },
      ],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>();
    configureApplication(app);
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
  });
  it('rejects unknown DTO fields using the shared pipe and filter', async () => {
    const result = await request(app.getHttpServer() as App)
      .post('/input')
      .send({ value: 2, forbidden: true })
      .expect(400);
    expect(result.body).toMatchObject({
      statusCode: 400,
      error: 'Bad Request',
      path: '/input',
      method: 'POST',
    });
    expect((result.body as { message: string[] }).message).toContain(
      'Unsupported request field',
    );
  });
  it('transforms input and preserves response/timing interceptors', async () => {
    const result = await request(app.getHttpServer() as App)
      .post('/input')
      .send({ value: '3' })
      .expect(201);
    expect(result.body).toMatchObject({ data: { value: 3, type: 'number' } });
    expect(result.headers['x-response-time']).toMatch(/ms$/);
    expect(metrics).toHaveBeenCalled();
  });
  it('serializes excluded fields and applies security/CORS headers', async () => {
    const result = await request(app.getHttpServer() as App)
      .get('/output')
      .set('Origin', 'http://localhost:3001')
      .expect(200);
    expect(result.body).toMatchObject({ data: { value: 'visible' } });
    expect(JSON.stringify(result.body)).not.toContain(
      'synthetic-bootstrap-canary',
    );
    expect(result.headers['x-content-type-options']).toBe('nosniff');
    expect(result.headers['access-control-allow-origin']).toBe(
      'http://localhost:3001',
    );
  });
  it('normalizes denied responses with the actual filter', async () => {
    const result = await request(app.getHttpServer() as App)
      .get('/denied')
      .expect(403);
    expect(result.body).toMatchObject({
      statusCode: 403,
      error: 'Forbidden',
      message: 'Forbidden',
      method: 'GET',
      path: '/denied',
    });
    expect((result.body as { timestamp: string }).timestamp).toEqual(
      expect.any(String),
    );
  });
  it('parses cookies through the shared middleware', async () => {
    const result = await request(app.getHttpServer() as App)
      .get('/cookies')
      .set('Cookie', 'probe=synthetic-cookie')
      .expect(200);
    expect(result.body).toMatchObject({ data: { parsed: true } });
  });
  it('preserves webhook bytes before the general JSON parser', async () => {
    const raw = '{ "event": "synthetic" }';
    const result = await request(app.getHttpServer() as App)
      .post('/api/integrations/github/webhook')
      .set('Content-Type', 'application/json')
      .send(raw)
      .expect(201);
    expect(result.body).toMatchObject({ data: { raw } });
  });
});
