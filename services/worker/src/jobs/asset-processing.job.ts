import { Processor } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Counter } from 'prom-client';

const jobCounter = new Counter({
  name: 'worker_jobs_processed',
  help: 'Number of jobs processed by the worker',
  labelNames: ['job_type', 'status'],
});

@Processor('asset-processing')
export class AssetProcessingJob {
  @Process('process-asset')
  async processAsset(job: Job<{ assetId: string; orgId: string }>) {
    try {
      // ... processing logic ...
      jobCounter.inc({ job_type: 'asset-processing', status: 'success' });
    } catch (error) {
      jobCounter.inc({ job_type: 'asset-processing', status: 'failed' });
      throw error;
    }
  }
}