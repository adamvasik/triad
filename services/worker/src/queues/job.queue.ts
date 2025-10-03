// services/worker/src/queues/job.queue.ts
import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class JobQueue {
  constructor(
    @InjectQueue('asset-processing') private assetQueue: Queue,
    @InjectQueue('thumbnail-generation') private thumbnailQueue: Queue,
    @InjectQueue('usdz-conversion') private usdzQueue: Queue,
    @InjectQueue('pdf-generation') private pdfQueue: Queue,
  ) {}

  async addAssetProcessingJob(data: { assetId: string; orgId: string }) {
    return this.assetQueue.add('process-asset', data);
  }

  async addThumbnailGenerationJob(data: { assetId: string; configId: string; fields: any }) {
    return this.thumbnailQueue.add('generate-thumbnail', data);
  }

  async addUsdzConversionJob(data: { assetId: string; glbUrl: string }) {
    return this.usdzQueue.add('convert-usdz', data);
  }

  async addPdfGenerationJob(data: { quoteId: string; configSnapshot: any }) {
    return this.pdfQueue.add('generate-pdf', data);
  }
}