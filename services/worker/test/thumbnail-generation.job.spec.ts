import { Test } from '@nestjs/testing';
import { ThumbnailGenerationJob } from '../src/jobs/thumbnail-generation.job';
import * as s3Helper from '../src/storage/s3.helper';
import * as dbHelper from '../src/storage/db.helper';

jest.mock('@gltf-transform/core', () => ({
  NodeIO: jest.fn().mockImplementation(() => ({
    registerExtensions: jest.fn().mockReturnThis(),
    readBinary: jest.fn().mockResolvedValue({
      getRoot: () => ({
        listMeshes: () => [],
      }),
    }),
  })),
}));

jest.mock('@gltf-transform/extensions', () => ({
  ALL_EXTENSIONS: [],
}));

jest.mock('../src/storage/s3.helper', () => {
  const actual = jest.requireActual('../src/storage/s3.helper');
  return {
    ...actual,
    createWorkerS3Client: jest.fn(() => ({})),
    getObjectBuffer: jest.fn().mockResolvedValue(Buffer.from('glTF000000000000')),
    uploadBuffer: jest.fn().mockResolvedValue('uploaded-key'),
  };
});

jest.mock('../src/storage/db.helper', () => ({
  updateAssetThumbnailPath: jest.fn().mockResolvedValue(undefined),
  updateQuoteThumbnailPath: jest.fn().mockResolvedValue(undefined),
}));

describe('ThumbnailGenerationJob', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('reads GLB from provided storagePath and writes asset thumbnail without touching Quote', async () => {
    const module = await Test.createTestingModule({
      providers: [ThumbnailGenerationJob],
    }).compile();
    const job = module.get(ThumbnailGenerationJob);

    const storagePath = 'assets/org-1/asset-1/pergola-custom.glb';
    const res = await job.process({
      data: {
        assetId: 'asset-1',
        orgId: 'org-1',
        storagePath,
        title: 'pergola-custom.glb',
      },
    } as any);

    expect(res.thumbnailKey).toBe('assets/org-1/asset-1/thumbnail.png');
    expect(s3Helper.getObjectBuffer).toHaveBeenCalledWith(expect.anything(), storagePath);
    expect(dbHelper.updateAssetThumbnailPath).toHaveBeenCalledWith(
      'asset-1',
      'org-1',
      'assets/org-1/asset-1/thumbnail.png',
    );
    expect(dbHelper.updateQuoteThumbnailPath).not.toHaveBeenCalled();
  });

  it('writes quote thumbnails to quotes/{orgId}/{quoteId}/thumbnail.png without overwriting Asset.thumbnailPath', async () => {
    const module = await Test.createTestingModule({
      providers: [ThumbnailGenerationJob],
    }).compile();
    const job = module.get(ThumbnailGenerationJob);

    const storagePath = 'assets/org-1/asset-1/pergola-custom.glb';
    const res = await job.process({
      data: {
        quoteId: 'quote-99',
        assetId: 'asset-1',
        orgId: 'org-1',
        storagePath,
        title: 'Pergola Quote',
        fields: { width: 5, frameColor: '#1e293b' },
      },
    } as any);

    expect(res.thumbnailKey).toBe('quotes/org-1/quote-99/thumbnail.png');
    expect(s3Helper.getObjectBuffer).toHaveBeenCalledWith(expect.anything(), storagePath);
    expect(s3Helper.uploadBuffer).toHaveBeenCalledWith(
      expect.anything(),
      'quotes/org-1/quote-99/thumbnail.png',
      expect.any(Buffer),
      'image/png',
    );
    expect(dbHelper.updateQuoteThumbnailPath).toHaveBeenCalledWith(
      'quote-99',
      'org-1',
      'quotes/org-1/quote-99/thumbnail.png',
    );
    expect(dbHelper.updateAssetThumbnailPath).not.toHaveBeenCalled();
  });
});
