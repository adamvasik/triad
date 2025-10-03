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