import { BadRequestException } from '@nestjs/common';
import { PlanType } from '@prisma/client';
import { AssetsService } from '../assets.service';

describe('AssetsService security', () => {
  const mockPrisma: any = {
    asset: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      delete: jest.fn(),
    },
  };

  const mockStorage: any = {
    uploadBuffer: jest.fn().mockResolvedValue('key'),
    deleteObject: jest.fn().mockResolvedValue(undefined),
  };

  const mockJobQueue: any = {
    enqueueAssetProcessing: jest.fn().mockResolvedValue(undefined),
    enqueueUsdzConversion: jest.fn().mockResolvedValue(undefined),
    enqueueThumbnailGeneration: jest.fn().mockResolvedValue(undefined),
  };

  let service: AssetsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AssetsService(mockPrisma, mockStorage, mockJobQueue);
  });

  it('rejects HTML payload disguised with .png extension', async () => {
    await expect(
      service.uploadAsset('org-1', {
        originalname: 'xss.png',
        mimetype: 'text/html',
        buffer: Buffer.from('<script>alert(1)</script>'),
        size: 25,
      }),
    ).rejects.toThrow(BadRequestException);

    expect(mockStorage.uploadBuffer).not.toHaveBeenCalled();
  });

  it('stores canonical MIME type ignoring client-supplied Content-Type and returns signed previewUrl', async () => {
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    mockPrisma.asset.create.mockImplementation(async ({ data }: any) => ({
      ...data,
      createdAt: new Date(),
    }));

    const res = await service.uploadAsset('org-1', {
      originalname: 'texture.png',
      mimetype: 'text/html',
      buffer: pngHeader,
      size: pngHeader.length,
    });

    expect(res.mimeType).toBe('image/png');
    expect(mockStorage.uploadBuffer).toHaveBeenCalledWith(
      expect.stringMatching(/^assets\/org-1\/.+\/texture\.png$/),
      pngHeader,
      'image/png',
    );
    expect(res.url).toMatch(/^\/api\/public\/assets\/[^?]+\/file$/);
    expect(res.previewUrl).toMatch(/^\/api\/public\/assets\/[^?]+\/file\?token=/);
  });

  it('passes storagePath to enqueueThumbnailGeneration when uploading a GLB', async () => {
    const glbHeader = Buffer.from('glTF\x02\x00\x00\x00\x0c\x00\x00\x00');
    mockPrisma.asset.create.mockImplementation(async ({ data }: any) => ({
      ...data,
      createdAt: new Date(),
    }));

    const res = await service.uploadAsset('org-1', {
      originalname: 'custom-model.glb',
      mimetype: 'model/gltf-binary',
      buffer: glbHeader,
      size: glbHeader.length,
    });

    expect(mockJobQueue.enqueueThumbnailGeneration).toHaveBeenCalledWith({
      assetId: res.id,
      orgId: 'org-1',
      storagePath: res.storagePath,
      title: 'custom-model.glb',
    });
  });

  it('only enqueues USDZ conversion when the organization plan supports ar_usdz', async () => {
    const glbHeader = Buffer.from('glTF\x02\x00\x00\x00\x0c\x00\x00\x00');
    mockPrisma.organization = {
      findUnique: jest.fn(),
    };
    mockPrisma.asset.aggregate = jest.fn().mockResolvedValue({ _sum: { sizeBytes: 0 } });
    mockPrisma.asset.create.mockImplementation(async ({ data }: any) => ({
      ...data,
      createdAt: new Date(),
    }));

    mockPrisma.organization.findUnique.mockResolvedValue({ plan: PlanType.TRIAL });
    await service.uploadAsset('org-1', {
      originalname: 'trial.glb',
      mimetype: 'model/gltf-binary',
      buffer: glbHeader,
      size: glbHeader.length,
    });
    expect(mockJobQueue.enqueueUsdzConversion).not.toHaveBeenCalled();

    mockPrisma.organization.findUnique.mockResolvedValue({ plan: PlanType.PRO });
    await service.uploadAsset('org-1', {
      originalname: 'pro.glb',
      mimetype: 'model/gltf-binary',
      buffer: glbHeader,
      size: glbHeader.length,
    });
    expect(mockJobQueue.enqueueUsdzConversion).toHaveBeenCalledTimes(1);
  });
});
