// services/worker/src/jobs/usdz-conversion.job.ts
import { Processor, Process } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { Logger } from '@nestjs/common';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

@Processor('usdz-conversion')
export class UsdzConversionJob {
  private readonly logger = new Logger(UsdzConversionJob.name);
  private readonly s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  });

  @Process('convert-usdz')
  async convertUsdz(job: Job<{ assetId: string; glbUrl: string }>) {
    const { assetId, glbUrl } = job.data;
    this.logger.log(`Converting glTF to USDZ for asset ${assetId}`);

    // Download glTF from S3 (or use glbUrl)
    // Use usd_from_gltf or similar tool (requires installation)
    const outputPath = `/tmp/${assetId}.usdz`;
    await execAsync(`usd_from_gltf ${glbUrl} ${outputPath}`);

    // Upload USDZ to S3
    const usdzBuffer = require('fs').readFileSync(outputPath);
    const putCommand = new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: `assets/${assetId}/model.usdz`,
      Body: usdzBuffer,
    });
    await this.s3Client.send(putCommand);

    this.logger.log(`USDZ conversion completed for asset ${assetId}`);
  }
}