import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { captureException } from '../observability/sentry.util';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const path = request?.url || '';
    const requestId = (request as any)?.requestId as string | undefined;
    const timestamp = new Date().toISOString();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const resBody = exception.getResponse();
      if (typeof resBody === 'string') {
        response.status(status).json({
          statusCode: status,
          message: resBody,
          path,
          timestamp,
          ...(requestId ? { requestId } : {}),
        });
        return;
      }

      response.status(status).json({
        ...(resBody as Record<string, unknown>),
        statusCode: status,
        path,
        timestamp,
        ...(requestId ? { requestId } : {}),
      });
      return;
    }

    const maybePrisma = exception as {
      code?: string;
      message?: string;
      stack?: string;
      meta?: Record<string, unknown>;
    };

    if (maybePrisma?.code === 'P2002') {
      response.status(HttpStatus.CONFLICT).json({
        statusCode: HttpStatus.CONFLICT,
        message: 'A record with these unique values already exists.',
        path,
        timestamp,
        ...(requestId ? { requestId } : {}),
      });
      return;
    }

    if (maybePrisma?.code === 'P2025') {
      response.status(HttpStatus.NOT_FOUND).json({
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Requested resource was not found.',
        path,
        timestamp,
        ...(requestId ? { requestId } : {}),
      });
      return;
    }

    if (maybePrisma?.code === 'P2003') {
      response.status(HttpStatus.BAD_REQUEST).json({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Invalid reference constraint.',
        path,
        timestamp,
        ...(requestId ? { requestId } : {}),
      });
      return;
    }

    this.logger.error(
      `Unhandled error on ${request?.method || 'UNKNOWN'} ${path}: ${maybePrisma?.message || String(exception)}`,
      maybePrisma?.stack,
    );
    captureException(exception, {
      requestId,
      method: request?.method,
      path,
    });

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
      path,
      timestamp,
      ...(requestId ? { requestId } : {}),
    });
  }
}
