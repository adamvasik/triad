import { Test } from '@nestjs/testing';
import { AssetProcessingJob } from '../src/jobs/asset-processing.job';
import { PdfGenerationJob } from '../src/jobs/pdf-generation.job';
import { ThumbnailGenerationJob } from '../src/jobs/thumbnail-generation.job';
import { UsdzConversionJob } from '../src/jobs/usdz-conversion.job';
import * as s3Helper from '../src/storage/s3.helper';

jest.mock('@gltf-transform/core', () => ({
  NodeIO: jest.fn().mockImplementation(() => ({
    registerExtensions: jest.fn().mockReturnThis(),
    readBinary: jest.fn().mockResolvedValue({
      getRoot: () => ({
        listNodes: () => [{ getName: () => 'Pergola_Root' }, { getName: () => 'Beam_F' }],
        listMeshes: () => [{ listPrimitives: () => [] }, { listPrimitives: () => [] }],
      }),
      transform: jest.fn().mockResolvedValue(undefined),
    }),
    writeBinary: jest.fn().mockResolvedValue(new Uint8Array([103, 108, 84, 70])),
  })),
}));

jest.mock('@gltf-transform/extensions', () => ({
  ALL_EXTENSIONS: [],
}));

jest.mock('@gltf-transform/functions', () => ({
  prune: jest.fn(() => 'prune'),
  dedup: jest.fn(() => 'dedup'),
}));

jest.mock('../src/storage/s3.helper', () => {
  const actual = jest.requireActual('../src/storage/s3.helper');
  return {
    ...actual,
    createWorkerS3Client: jest.fn(() => ({})),
    getObjectBuffer: jest.fn(),
    uploadBuffer: jest.fn().mockResolvedValue('uploaded-key'),
  };
});

describe('Worker Jobs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('AssetProcessingJob inspects, optimizes, and uploads a GLB', async () => {
    (s3Helper.getObjectBuffer as jest.Mock).mockResolvedValueOnce(Buffer.from('glTF'));

    const module = await Test.createTestingModule({
      providers: [AssetProcessingJob],
    }).compile();
    const job = module.get(AssetProcessingJob);

    const result = await job.process({
      data: { assetId: 'asset-1', orgId: 'org-1' },
    } as any);

    expect(result.nodeNames).toEqual(['Pergola_Root', 'Beam_F']);
    expect(result.meshCount).toBe(2);
    expect(result.optimizedKey).toBe('assets/org-1/asset-1/optimized.glb');
    expect(s3Helper.uploadBuffer).toHaveBeenCalledWith(
      expect.anything(),
      'assets/org-1/asset-1/optimized.glb',
      expect.any(Buffer),
      'model/gltf-binary',
    );
  });

  it('PdfGenerationJob generates and uploads a PDF buffer', async () => {
    const module = await Test.createTestingModule({
      providers: [PdfGenerationJob],
    }).compile();
    const job = module.get(PdfGenerationJob);

    const result = await job.process({
      data: {
        quoteId: 'q-1',
        orgId: 'org-1',
        leadId: 'l-1',
        configName: 'Pergola',
        customerInfo: { name: 'Alice', email: 'alice@example.com' },
        fields: { width: 4 },
        lineItems: [{ label: 'Base Price', amount_cents: 450000 }],
        totalPriceCents: 450000,
        currency: 'EUR',
      },
    } as any);

    expect(result.pdfKey).toBe('quotes/org-1/q-1/quote.pdf');
    expect(s3Helper.uploadBuffer).toHaveBeenCalledWith(
      expect.anything(),
      'quotes/org-1/q-1/quote.pdf',
      expect.any(Buffer),
      'application/pdf',
    );
  });

  it('PdfGenerationJob handles invalid currency and falsy field values safely', async () => {
    const module = await Test.createTestingModule({
      providers: [PdfGenerationJob],
    }).compile();
    const job = module.get(PdfGenerationJob);

    const result = await job.process({
      data: {
        quoteId: 'q-2',
        orgId: 'org-1',
        leadId: 'l-2',
        fields: { zeroVal: 0, boolVal: false, nested: { a: 1 } },
        lineItems: [{ label: 'Item', amount_cents: NaN }],
        totalPriceCents: NaN,
        currency: 'INVALID',
      },
    } as any);

    expect(result.pdfKey).toBe('quotes/org-1/q-2/quote.pdf');
  });

  it('ThumbnailGenerationJob renders and uploads a PNG thumbnail', async () => {
    const module = await Test.createTestingModule({
      providers: [ThumbnailGenerationJob],
    }).compile();
    const job = module.get(ThumbnailGenerationJob);

    const result = await job.process({
      data: {
        assetId: 'asset-1',
        orgId: 'org-1',
        title: 'Bioclimatic Pergola',
        fields: { width: 4, frameColor: '#334155' },
      },
    } as any);

    expect(result.thumbnailKey).toBe('assets/org-1/asset-1/thumbnail.png');
    expect(s3Helper.uploadBuffer).toHaveBeenCalledWith(
      expect.anything(),
      'assets/org-1/asset-1/thumbnail.png',
      expect.any(Buffer),
      'image/png',
    );
  });

  it('UsdzConversionJob skips gracefully if usd_from_gltf is not installed', async () => {
    (s3Helper.getObjectBuffer as jest.Mock).mockResolvedValueOnce(Buffer.from('glTF'));

    const module = await Test.createTestingModule({
      providers: [UsdzConversionJob],
    }).compile();
    const job = module.get(UsdzConversionJob);

    const result = await job.process({
      data: { assetId: 'asset-1', orgId: 'org-1' },
    } as any);

    expect(['completed', 'skipped']).toContain(result.status);
  });

  it('rejects path traversal in assetId, orgId, quoteId, and storagePath', async () => {
    const module = await Test.createTestingModule({
      providers: [
        UsdzConversionJob,
        AssetProcessingJob,
        PdfGenerationJob,
        ThumbnailGenerationJob,
      ],
    }).compile();

    const usdzJob = module.get(UsdzConversionJob);
    const assetJob = module.get(AssetProcessingJob);
    const pdfJob = module.get(PdfGenerationJob);
    const thumbJob = module.get(ThumbnailGenerationJob);

    await expect(
      usdzJob.process({ data: { assetId: '../../etc/passwd', orgId: 'org-1' } } as any),
    ).rejects.toThrow('Invalid assetId');

    await expect(
      assetJob.process({
        data: {
          assetId: 'asset-1',
          orgId: 'org-1',
          storagePath: 'assets/org-2/secret/original.glb',
        },
      } as any),
    ).rejects.toThrow('tenant prefix boundary');

    await expect(
      pdfJob.process({
        data: {
          quoteId: '../escape',
          orgId: 'org-1',
          leadId: 'l-1',
          totalPriceCents: 100,
          currency: 'EUR',
        },
      } as any),
    ).rejects.toThrow('Invalid quoteId');

    await expect(
      thumbJob.process({ data: { assetId: 'asset-1', orgId: undefined } } as any),
    ).rejects.toThrow('Invalid orgId');

    expect(() => s3Helper.assertSafeS3Key('assets/org-1/../org-2/file.glb')).toThrow(
      'path traversal',
    );
  });
});
