import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger, VersioningType, ValidationPipe } from '@nestjs/common';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { StructuredLoggerService } from './common/logging/structured-logger.service';
import { captureException, initSentry } from './common/observability/sentry.util';
const cookieParser = require('cookie-parser');

async function bootstrap() {
  initSentry('triad-api');

  const structuredLogger = new StructuredLoggerService('triad-api');
  const logger = new Logger('Bootstrap');

  process.on('unhandledRejection', (reason) => {
    logger.error(
      'Unhandled Promise Rejection',
      reason instanceof Error ? reason.stack : String(reason),
    );
    captureException(reason, { source: 'unhandledRejection' });
  });
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught Exception', err.stack || err.message);
    captureException(err, { source: 'uncaughtException' });
  });

  const app = await NestFactory.create(AppModule, {
    rawBody: true,
    bufferLogs: true,
    logger: structuredLogger,
  });

  app.useLogger(structuredLogger);
  app.enableShutdownHooks();

  const httpInstance = app.getHttpAdapter().getInstance() as any;
  if (typeof httpInstance?.set === 'function') {
    const trustProxyHops = parseInt(process.env.TRUST_PROXY_HOPS || '1', 10);
    httpInstance.set('trust proxy', Number.isFinite(trustProxyHops) ? trustProxyHops : 1);
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  const corsOrigins = (
    process.env.CORS_ORIGIN || 'http://localhost:3000,http://localhost:3001'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-csrf-token', 'x-request-id'],
    exposedHeaders: ['X-Request-Id', 'X-Total-Count'],
  });

  app.use(
    json({
      limit: '10mb',
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );
  app.use(urlencoded({ extended: true, limit: '10mb' }));
  app.use(cookieParser());

  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = parseInt(process.env.PORT || '4000', 10);
  await app.listen(port);
  logger.log(`API listening on port ${port}`);
}
bootstrap();
