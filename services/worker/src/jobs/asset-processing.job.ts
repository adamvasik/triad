import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { Counter } from 'prom-client';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup } from '@gltf-transform/functions';
import {
  assertSafePathSegment,
  assertSafeS3Key,
  createWorkerS3Client,
  getObjectBuffer,
  uploadBuffer,
} from '../storage/s3.helper';
import { updateAssetProcessingResult } from '../storage/db.helper';
import { captureWorkerException } from '../observability';

const MAX_ASSET_BYTES = 100 * 1024 * 1024;

const jobCounter = new Counter({
  name: 'worker_jobs_processed',
  help: 'Number of jobs processed by the worker',
  labelNames: ['job_type', 'status'],
});

@Processor('asset-processing', {
  concurrency: parseInt(process.env.WORKER_CONCURRENCY || '2', 10),
  lockDuration: 60_000,
})
export class AssetProcessingJob extends WorkerHost {
  private readonly logger = new Logger(AssetProcessingJob.name);
  private readonly s3Client = createWorkerS3Client();

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error) {
    this.logger.error(
      `[asset-processing] job ${job?.id} failed on attempt ${job?.attemptsMade}: ${error?.message}`,
    );
    captureWorkerException(error, {
      queue: 'asset-processing',
      jobId: job?.id,
      attemptsMade: job?.attemptsMade,
    });
  }

  async process(
    job: Job<{ assetId: string; orgId: string; storagePath?: string }>,
  ): Promise<{ nodeNames: string[]; meshCount: number; optimizedKey: string }> {
    const safeAssetId = assertSafePathSegment(job.data.assetId, 'assetId');
    const safeOrgId = assertSafePathSegment(job.data.orgId, 'orgId');
    const prefix = `assets/${safeOrgId}/${safeAssetId}/`;
    const sourceKey = assertSafeS3Key(
      job.data.storagePath || `${prefix}original.glb`,
      prefix,
    );
    const optimizedKey = `${prefix}optimized.glb`;

    try {
      this.logger.log(`Processing 3D asset ${safeAssetId} for org ${safeOrgId}`);
      const buffer = await getObjectBuffer(this.s3Client, sourceKey);
      if (buffer.length > MAX_ASSET_BYTES) {
        throw new Error(`Asset exceeds max processing size (${MAX_ASSET_BYTES} bytes).`);
      }

      const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
      const document = await io.readBinary(new Uint8Array(buffer));

      const root = document.getRoot();
      const nodeNames = root
        .listNodes()
        .map((n) => n.getName())
        .filter((name): name is string => Boolean(name));
      const meshCount = root.listMeshes().length;

      await document.transform(prune(), dedup());
      const optimizedBytes = await io.writeBinary(document);

      await uploadBuffer(
        this.s3Client,
        optimizedKey,
        Buffer.from(optimizedBytes),
        'model/gltf-binary',
      );

      await updateAssetProcessingResult(safeAssetId, safeOrgId, {
        optimizedPath: optimizedKey,
        status: 'READY',
        metadata: { nodeNames, meshCount },
      });

      jobCounter.inc({ job_type: 'asset-processing', status: 'success' });
      return { nodeNames, meshCount, optimizedKey };
    } catch (error) {
      jobCounter.inc({ job_type: 'asset-processing', status: 'failed' });
      const maxAttempts = job.opts?.attempts ?? 1;
      if (job.attemptsMade + 1 >= maxAttempts) {
        await updateAssetProcessingResult(safeAssetId, safeOrgId, {
          status: 'FAILED',
        });
      }
      this.logger.error(`Asset processing failed for ${safeAssetId}: ${String(error)}`);
      throw error;
    }
  }
}
