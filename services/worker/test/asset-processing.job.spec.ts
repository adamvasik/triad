// services/worker/src/jobs/asset-processing.job.spec.ts
import { Test } from '@nestjs/testing';
import { AssetProcessingJob } from './asset-processing.job';
import { S3Client } from '@aws-sdk/client-s3';

describe('AssetProcessingJob', () => {
  let job: AssetProcessingJob;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [AssetProcessingJob],
    }).compile();
    job = module.get<AssetProcessingJob>(AssetProcessingJob);
  });

  it('should process glTF asset', async () => {
    // Mock S3 and glTF-Transform
    jest.spyOn(job['s3Client'], 'send').mockResolvedValue({});
    jest.spyOn(gltfTransform, 'read').mockResolvedValue({} as any);
    jest.spyOn(gltfTransform, 'writeBinary').mockResolvedValue(Buffer.from(''));

    await job.processAsset({ data: { assetId: '123', orgId: 'org1' } } as any);
    expect(job['s3Client'].send).toHaveBeenCalled();
  });
});