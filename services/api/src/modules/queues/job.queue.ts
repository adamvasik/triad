import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class JobQueue {
  private readonly logger = new Logger(JobQueue.name);

  constructor(
    @InjectQueue('asset-processing') private readonly assetQueue: Queue,
    @InjectQueue('thumbnail-generation') private readonly thumbnailQueue: Queue,
    @InjectQueue('usdz-conversion') private readonly usdzQueue: Queue,
    @InjectQueue('pdf-generation') private readonly pdfQueue: Queue,
  ) {}

  async enqueueAssetProcessing(assetId: string, orgId: string, storagePath?: string) {
    try {
      await this.assetQueue.add('process-asset', { assetId, orgId, storagePath });
    } catch (err) {
      this.logger.warn(`Failed to enqueue asset-processing for ${assetId}: ${String(err)}`);
    }
  }

  async enqueueThumbnailGeneration(payload: {
    assetId: string;
    orgId: string;
    configId?: string;
    quoteId?: string;
    storagePath?: string;
    fields?: Record<string, any>;
    title?: string;
  }) {
    try {
      await this.thumbnailQueue.add('generate-thumbnail', payload);
    } catch (err) {
      this.logger.warn(`Failed to enqueue thumbnail-generation: ${String(err)}`);
    }
  }

  async enqueueUsdzConversion(payload: {
    assetId: string;
    orgId: string;
    storagePath: string;
  }) {
    try {
      await this.usdzQueue.add('convert-usdz', payload);
    } catch (err) {
      this.logger.warn(`Failed to enqueue usdz-conversion: ${String(err)}`);
    }
  }

  async enqueuePdfGeneration(payload: {
    quoteId: string;
    orgId: string;
    leadId: string;
    configName: string;
    customerInfo: Record<string, any>;
    fields: Record<string, any>;
    lineItems: Array<{ label: string; amount_cents: number }>;
    totalPriceCents: number;
    currency: string;
  }) {
    try {
      await this.pdfQueue.add('generate-pdf', payload);
    } catch (err) {
      this.logger.warn(`Failed to enqueue pdf-generation for ${payload.quoteId}: ${String(err)}`);
    }
  }
}
