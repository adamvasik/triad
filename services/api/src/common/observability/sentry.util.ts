import * as Sentry from '@sentry/node';

let sentryInitialized = false;

export function initSentry(serviceName = 'triad-api'): boolean {
  const dsn = process.env.SENTRY_DSN?.trim();
  if (!dsn || sentryInitialized) {
    return sentryInitialized;
  }

  const tracesSampleRate = Number(
    process.env.SENTRY_TRACES_SAMPLE_RATE || '0.1',
  );

  Sentry.init({
    dsn,
    environment:
      process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
    release: process.env.APP_VERSION || undefined,
    tracesSampleRate: Number.isFinite(tracesSampleRate)
      ? Math.min(Math.max(tracesSampleRate, 0), 1)
      : 0.1,
    initialScope: {
      tags: { service: serviceName },
    },
  });

  sentryInitialized = true;
  return true;
}

export function captureException(
  error: unknown,
  context?: Record<string, unknown>,
): void {
  if (!sentryInitialized) {
    return;
  }
  Sentry.withScope((scope) => {
    if (context) {
      scope.setExtras(context);
      if (typeof context.requestId === 'string') {
        scope.setTag('requestId', context.requestId);
      }
    }
    Sentry.captureException(error);
  });
}
