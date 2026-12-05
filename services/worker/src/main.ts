import 'dotenv/config';
import * as http from 'node:http';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { register } from 'prom-client';
import { AppModule } from './app.module';
import { closeWorkerDbPool } from './storage/db.helper';
import {
  captureWorkerException,
  initWorkerSentry,
  WorkerStructuredLogger,
} from './observability';

async function bootstrap() {
  initWorkerSentry();
  const structuredLogger = new WorkerStructuredLogger();
  const logger = new Logger('WorkerBootstrap');

  process.on('unhandledRejection', (reason) => {
    logger.error('Worker Unhandled Promise Rejection', String(reason));
    captureWorkerException(reason, { source: 'unhandledRejection' });
  });
  process.on('uncaughtException', (err) => {
    logger.error('Worker Uncaught Exception', err.stack || err.message);
    captureWorkerException(err, { source: 'uncaughtException' });
  });

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: structuredLogger,
  });
  app.useLogger(structuredLogger);
  app.enableShutdownHooks();

  const metricsPort = parseInt(process.env.WORKER_METRICS_PORT || '9091', 10);
  const server = http.createServer(async (req, res) => {
    const reqUrl = req.url || '/';
    if (reqUrl === '/health' || reqUrl === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'ok',
          service: 'worker',
          timestamp: new Date().toISOString(),
        }),
      );
      return;
    }

    if (reqUrl === '/metrics') {
      try {
        res.writeHead(200, { 'Content-Type': register.contentType });
        res.end(await register.metrics());
      } catch (err: any) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end(err?.message || 'Unable to collect metrics');
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  server.listen(metricsPort, () => {
    logger.log(`Worker health/metrics endpoint listening on port ${metricsPort}`);
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.log(`Received ${signal}; shutting down worker gracefully...`);

    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    await app.close();
    await closeWorkerDbPool();
    logger.log('Worker shutdown complete');
    process.exit(0);
  };

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });

  logger.log('Worker started');
}

bootstrap();
