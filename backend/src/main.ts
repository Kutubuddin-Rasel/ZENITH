import { configureApplication } from './configure-application';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { Logger } from 'nestjs-pino';
import { RedisIoAdapter } from './common/adapters/redis-io.adapter';
import { HTTPSConfigService } from './encryption/config/https.config';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as https from 'https';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true, // Buffer logs until Pino is ready
  });

  // Use Pino logger globally
  app.useLogger(app.get(Logger));
  const logger = app.get(Logger);

  const configService = app.get(ConfigService);

  // Enable graceful shutdown hooks
  app.enableShutdownHooks();

  // WebSocket Redis Adapter for horizontal scaling
  const redisAdapter = new RedisIoAdapter(app, configService);
  try {
    await redisAdapter.connectToRedis();
    app.useWebSocketAdapter(redisAdapter);
    logger.log('WebSocket adapter: Redis (horizontal scaling enabled)');
  } catch (error) {
    logger.warn('Redis WebSocket adapter failed, using default:', error);
  }

  configureApplication(app);

  // Swagger Documentation
  const config = new DocumentBuilder()
    .setTitle('Zenith API')
    .setDescription('Project Management for Modern Software Teams')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  // HTTPS configuration
  const httpsConfigService = new HTTPSConfigService(configService);
  const httpsConfig = httpsConfigService.getHTTPSConfig();

  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';

  if (httpsConfig) {
    // Start HTTPS server
    const server = https.createServer(
      httpsConfig,
      app.getHttpAdapter().getInstance() as Parameters<
        typeof https.createServer
      >[1],
    );

    server.listen(port, host, () => {
      logger.log(`🚀 Application is running on: https://${host}:${port}`);
      logger.log(`🔒 HTTPS enabled with SSL certificates`);
    });
  } else {
    // Start HTTP server (development only)
    logger.warn(
      '⚠️  HTTPS not configured, running in HTTP mode (not recommended for production)',
    );
    await app.listen(port, host);
    logger.log(`🚀 Application is running on: http://${host}:${port}`);
  }
}
void bootstrap();
