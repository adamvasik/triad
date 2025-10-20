import { Controller, Post, Body } from '@nestjs/common';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { JobQueue } from '../queues/job.queue';
import { generateUUID } from '@triad/utils/crypto';

@Controller('assets')
export class AssetsController {
  constructor(
    private readonly s3Client: S3Client,
    private readonly jobQueue: JobQueue,
  ) {}

  @Post('upload')
  async uploadAsset(@Body() { orgId, file }: { orgId: string; file: Buffer }) {
    const assetId = generateUUID();
    await this.s3Client.send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: `assets/${orgId}/${assetId}/original.glb`,
        Body: file,
      }),
    );
    await this.jobQueue.enqueueAssetProcessing(assetId, orgId);
    return { assetId };
  }
}