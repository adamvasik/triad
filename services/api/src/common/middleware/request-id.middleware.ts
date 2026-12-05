import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { createAppPinoLogger } from '../logging/structured-logger.service';

const SAFE_REQUEST_ID_RE = /^[a-zA-Z0-9._-]{8,128}$/;

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  private readonly logger = createAppPinoLogger('triad-api-http');

  use(req: Request, res: Response, next: NextFunction) {
    const incomingRaw = req.headers['x-request-id'];
    const incoming = Array.isArray(incomingRaw) ? incomingRaw[0] : incomingRaw;
    const trimmed = typeof incoming === 'string' ? incoming.trim() : '';
    const requestId = SAFE_REQUEST_ID_RE.test(trimmed) ? trimmed : randomUUID();

    (req as any).requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    const startHr = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;
      const reqPath = req.originalUrl || req.path || '';
      const isHealth =
        reqPath === '/health' ||
        reqPath.startsWith('/health/') ||
        reqPath === '/v1/health' ||
        reqPath.startsWith('/v1/health/');

      const payload = {
        requestId,
        method: req.method,
        path: reqPath,
        statusCode: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
        ip: req.ip,
        tenantOrgId: (req as any).tenant?.orgId,
      };

      if (res.statusCode >= 500) {
        this.logger.error(payload, 'http_request');
      } else if (isHealth && res.statusCode < 400) {
        this.logger.debug(payload, 'http_request');
      } else {
        this.logger.info(payload, 'http_request');
      }
    });

    next();
  }
}
