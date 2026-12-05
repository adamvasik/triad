import { Injectable, LoggerService } from '@nestjs/common';
import pino, { DestinationStream, Logger } from 'pino';

export const DEFAULT_LOG_REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'headers.authorization',
  'headers.cookie',
  'authorization',
  'password',
  'passwordHash',
  '*.password',
  '*.passwordHash',
  '*.token',
  '*.refreshToken',
  '*.secret',
  '*.smtpPass',
  '*.stripeKey',
  'token',
  'refreshToken',
  'secret',
];

export function createAppPinoLogger(
  serviceName = 'triad-api',
  destination?: DestinationStream,
): Logger {
  const isTest =
    process.env.NODE_ENV === 'test' || Boolean(process.env.JEST_WORKER_ID);
  const level = process.env.LOG_LEVEL || (isTest ? 'silent' : 'info');

  const options = {
    level,
    base: { service: serviceName },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: DEFAULT_LOG_REDACT_PATHS,
      censor: '[REDACTED]',
    },
  };

  return destination ? pino(options, destination) : pino(options);
}

@Injectable()
export class StructuredLoggerService implements LoggerService {
  private readonly logger: Logger;

  constructor(serviceName = 'triad-api') {
    this.logger = createAppPinoLogger(serviceName);
  }

  getPino(): Logger {
    return this.logger;
  }

  log(message: any, context?: string) {
    this.write('info', message, context);
  }

  error(message: any, trace?: string, context?: string) {
    if (typeof message === 'object' && message !== null) {
      this.logger.error({ ...message, context, trace }, message.message || 'Error');
      return;
    }
    this.logger.error({ context, trace }, String(message));
  }

  warn(message: any, context?: string) {
    this.write('warn', message, context);
  }

  debug(message: any, context?: string) {
    this.write('debug', message, context);
  }

  verbose(message: any, context?: string) {
    this.write('trace', message, context);
  }

  private write(
    level: 'info' | 'warn' | 'debug' | 'trace',
    message: any,
    context?: string,
  ) {
    if (typeof message === 'object' && message !== null) {
      this.logger[level]({ ...message, ...(context ? { context } : {}) });
      return;
    }
    this.logger[level]({ ...(context ? { context } : {}) }, String(message));
  }
}
