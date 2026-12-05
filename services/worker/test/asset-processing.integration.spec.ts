import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';

jest.mock('@gltf-transform/core', () => ({ NodeIO: jest.fn() }));
jest.mock('@gltf-transform/extensions', () => ({ ALL_EXTENSIONS: [] }));
jest.mock('@gltf-transform/functions', () => ({ prune: jest.fn(), dedup: jest.fn() }));

import { AssetProcessingJob } from '../src/jobs/asset-processing.job';

describe('Worker Module Integration', () => {
  it('registers queue token and resolves AssetProcessingJob', async () => {
    const mockQueue = { add: jest.fn().mockResolvedValue({ id: 'job-1' }) };
    const module = await Test.createTestingModule({
      providers: [
        AssetProcessingJob,
        { provide: getQueueToken('asset-processing'), useValue: mockQueue },
      ],
    }).compile();

    const queue = module.get(getQueueToken('asset-processing'));
    await queue.add('process-asset', { assetId: '123', orgId: 'org1' });
    expect(mockQueue.add).toHaveBeenCalledWith('process-asset', {
      assetId: '123',
      orgId: 'org1',
    });
  });
});
