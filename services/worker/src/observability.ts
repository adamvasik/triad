import { LoggerService } from '@nestjs/common';
import * as Sentry from '@sentry/node';
const pinoModule = require('pino');

const pinoFactory = pinoModule.default || pinoModule;

const isTest =
  process.env.NODE_ENV === 'test' || Boolean(process.env.JEST_WORKER_ID);

export const workerPinoLogger = pinoFactory({
  level: process.env.LOG_LEVEL || (isTest ? 'silent' : 'info'),
  base: { service: 'triad-worker' },
  redact: {
    paths: ['*.password', '*.token', '*.secret', 'DATABASE_URL', 'REDIS_PASSWORD'],
    censor: '[REDACTED]',
  },
});

export class WorkerStructuredLogger implements LoggerService {
  log(message: any, context?: string) {
    workerPinoLogger.info({ ...(context ? { context } : {}) }, String(message));
  }

  error(message: any, trace?: string, context?: string) {
    workerPinoLogger.error(
      { ...(context ? { context } : {}), ...(trace ? { trace } : {}) },
      String(message),
    );
  }

  warn(message: any, context?: string) {
    workerPinoLogger.warn({ ...(context ? { context } : {}) }, String(message));
  }

  debug(message: any, context?: string) {
    workerPinoLogger.debug({ ...(context ? { context } : {}) }, String(message));
  }

  verbose(message: any, context?: string) {
    workerPinoLogger.trace({ ...(context ? { context } : {}) }, String(message));
  }
}

let sentryInitialized = false;

export function initWorkerSentry(): boolean {
  const dsn = process.env.SENTRY_DSN?.trim();
  if (!dsn || sentryInitialized) {
    return sentryInitialized;
  }

  Sentry.init({
    dsn,
    environment:
      process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
    release: process.env.APP_VERSION || undefined,
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE || '0.1'),
    initialScope: {
      tags: { service: 'triad-worker' },
    },
  });

  sentryInitialized = true;
  return true;
}

export function captureWorkerException(
  error: unknown,
  context?: Record<string, unknown>,
): void {
  if (!sentryInitialized) {
    return;
  }
  Sentry.withScope((scope) => {
    if (context) {
      scope.setExtras(context);
    }
    Sentry.captureException(error);
  });
}
