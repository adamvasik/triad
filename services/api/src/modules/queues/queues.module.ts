import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JobQueue } from './job.queue';

const DEFAULT_JOB_OPTIONS = {
  attempts: 3,
  backoff: {
    type: 'exponential',
    delay: 2000,
  },
  removeOnComplete: {
    count: 500,
    age: 86400,
  },
  removeOnFail: {
    count: 1000,
    age: 604800,
  },
};

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const password = configService.get<string>('REDIS_PASSWORD');
        const useTls = configService.get<string>('REDIS_TLS') === 'true';

        return {
          connection: {
            host: configService.get<string>('REDIS_HOST', 'localhost'),
            port: parseInt(configService.get<string>('REDIS_PORT', '6379'), 10),
            ...(password ? { password } : {}),
            ...(useTls ? { tls: {} } : {}),
            maxRetriesPerRequest: 1,
            enableReadyCheck: false,
            lazyConnect: true,
          },
          defaultJobOptions: DEFAULT_JOB_OPTIONS,
        };
      },
    }),
    BullModule.registerQueue(
      { name: 'asset-processing' },
      { name: 'thumbnail-generation' },
      { name: 'usdz-conversion' },
      { name: 'pdf-generation' },
    ),
  ],
  providers: [JobQueue],
  exports: [JobQueue],
})
export class QueuesModule {}
