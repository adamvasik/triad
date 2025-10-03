import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class JobQueue {
  constructor(
    @InjectQueue('asset-processing') private assetQueue: Queue,
    // ... other queues
  ) {}

  async enqueueAssetProcessing(assetId: string, orgId: string) {
    await this.assetQueue.add('process-asset', { assetId, orgId });
  }
}