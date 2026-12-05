import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AssetProcessingJob } from './jobs/asset-processing.job';
import { UsdzConversionJob } from './jobs/usdz-conversion.job';
import { ThumbnailGenerationJob } from './jobs/thumbnail-generation.job';
import { PdfGenerationJob } from './jobs/pdf-generation.job';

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

@Module({
  imports: [
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379', 10),
        ...(process.env.REDIS_PASSWORD
          ? { password: process.env.REDIS_PASSWORD }
          : {}),
        ...(process.env.REDIS_TLS === 'true' ? { tls: {} } : {}),
        maxRetriesPerRequest: null,
      },
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    }),
    BullModule.registerQueue({ name: 'asset-processing' }),
    BullModule.registerQueue({ name: 'thumbnail-generation' }),
    BullModule.registerQueue({ name: 'usdz-conversion' }),
    BullModule.registerQueue({ name: 'pdf-generation' }),
  ],
  providers: [
    AssetProcessingJob,
    UsdzConversionJob,
    ThumbnailGenerationJob,
    PdfGenerationJob,
  ],
})
export class AppModule {}
