// services/worker/src/app.module.ts
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AssetProcessingJob } from './jobs/asset-processing.job';
import { UsdzConversionJob } from './jobs/usdz-conversion.job';
import { ThumbnailGenerationJob } from './jobs/thumbnail-generation.job';
import { PdfGenerationJob } from './jobs/pdf-generation.job';

@Module({
  imports: [
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT) || 6379,
      },
    }),
    BullModule.registerQueue({
      name: 'asset-processing',
    }),
    BullModule.registerQueue({
      name: 'thumbnail-generation',
    }),
    BullModule.registerQueue({
      name: 'usdz-conversion',
    }),
    BullModule.registerQueue({
      name: 'pdf-generation',
    }),
  ],
  providers: [
    AssetProcessingJob,
    UsdzConversionJob,
    ThumbnailGenerationJob,
    PdfGenerationJob,
  ],
})
export class AppModule {}