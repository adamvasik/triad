import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { execFile } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import {
  assertSafePathSegment,
  assertSafeS3Key,
  createWorkerS3Client,
  getObjectBuffer,
  uploadBuffer,
} from '../storage/s3.helper';
import { updateAssetUsdzPath } from '../storage/db.helper';
import { captureWorkerException } from '../observability';

const execFileAsync = promisify(execFile);

@Processor('usdz-conversion', {
  concurrency: parseInt(process.env.WORKER_CONCURRENCY || '2', 10),
  lockDuration: 60_000,
})
export class UsdzConversionJob extends WorkerHost {
  private readonly logger = new Logger(UsdzConversionJob.name);
  private readonly s3Client = createWorkerS3Client();

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error) {
    this.logger.error(
      `[usdz-conversion] job ${job?.id} failed on attempt ${job?.attemptsMade}: ${error?.message}`,
    );
    captureWorkerException(error, {
      queue: 'usdz-conversion',
      jobId: job?.id,
      attemptsMade: job?.attemptsMade,
    });
  }

  private async isConverterAvailable(binary: string): Promise<boolean> {
    try {
      await execFileAsync(binary, ['--help'], { timeout: 5_000 });
      return true;
    } catch (err: any) {
      if (err?.code === 'ENOENT') {
        return false;
      }
      // Binary exists even if --help exited non-zero
      return true;
    }
  }

  async process(
    job: Job<{ assetId: string; orgId?: string; storagePath?: string }>,
  ): Promise<{ status: string; usdzKey?: string; reason?: string }> {
    const safeAssetId = assertSafePathSegment(job.data.assetId, 'assetId');
    const safeOrgId = assertSafePathSegment(job.data.orgId, 'orgId');
    const prefix = `assets/${safeOrgId}/${safeAssetId}/`;
    const sourceKey = assertSafeS3Key(
      job.data.storagePath || `${prefix}original.glb`,
      prefix,
    );
    const usdzKey = `${prefix}model.usdz`;
    const converterBin = process.env.USD_FROM_GLTF_PATH || 'usd_from_gltf';

    const converterReady = await this.isConverterAvailable(converterBin);
    if (!converterReady) {
      this.logger.warn(
        `usd_from_gltf binary not installed; skipping USDZ conversion for asset ${safeAssetId}`,
      );
      return { status: 'skipped', reason: 'usd_from_gltf not installed' };
    }

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'triad-usdz-'));
    const resolvedTmp = path.resolve(tmpDir) + path.sep;
    const inputPath = path.resolve(tmpDir, `${safeAssetId}.glb`);
    const outputPath = path.resolve(tmpDir, `${safeAssetId}.usdz`);

    if (!inputPath.startsWith(resolvedTmp) || !outputPath.startsWith(resolvedTmp)) {
      throw new Error('Unsafe temporary file path resolved outside temp directory.');
    }

    try {
      const glbBuffer = await getObjectBuffer(this.s3Client, sourceKey);
      await fs.writeFile(inputPath, glbBuffer);

      try {
        await execFileAsync(converterBin, [inputPath, outputPath], {
          timeout: 60_000,
          maxBuffer: 10 * 1024 * 1024,
        });
      } catch (err: any) {
        if (err?.code === 'ENOENT') {
          this.logger.warn(
            `usd_from_gltf binary not installed; skipping USDZ conversion for asset ${safeAssetId}`,
          );
          return { status: 'skipped', reason: 'usd_from_gltf not installed' };
        }
        throw err;
      }

      const usdzBuffer = await fs.readFile(outputPath);
      await uploadBuffer(this.s3Client, usdzKey, usdzBuffer, 'model/vnd.usdz+zip');
      await updateAssetUsdzPath(safeAssetId, safeOrgId, usdzKey);
      this.logger.log(`USDZ conversion completed for asset ${safeAssetId}`);
      return { status: 'completed', usdzKey };
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}
