// services/worker/src/main.ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  console.log('Worker started');
  // No HTTP server; worker processes jobs via BullMQ
}
bootstrap();