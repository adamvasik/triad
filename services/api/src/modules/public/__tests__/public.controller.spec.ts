import { ConfigStatus, OrganizationStatus } from '@prisma/client';
import { PassThrough, Readable } from 'stream';
import { PublicController } from '../public.controller';

describe('PublicController', () => {
  const buildRes = () => {
    const res: any = new PassThrough();
    res.headers = {} as Record<string, string>;
    res.statusCode = 200;
    res.set = jest.fn((h: Record<string, string>) => {
      Object.assign(res.headers, h);
      return res;
    });
    res.status = jest.fn((code: number) => {
      res.statusCode = code;
      return res;
    });
    res.redirect = jest.fn();
    return res;
  };

  it('prefers optimizedPath by default, supports variant=original, caches published checks, and returns 304 on ETag match', async () => {
    const mockPrisma: any = {
      asset: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'asset-1',
          organizationId: 'org-1',
          storagePath: 'assets/org-1/asset-1/raw.glb',
          optimizedPath: 'assets/org-1/asset-1/optimized.glb',
          mimeType: 'model/gltf-binary',
          organization: { id: 'org-1', status: OrganizationStatus.ACTIVE },
        }),
      },
      config: {
        findMany: jest.fn().mockResolvedValue([
          {
            publishedJsonConfig: {
              assets: [{ id: 'asset-1', url: '/api/public/assets/asset-1/file' }],
            },
          },
        ]),
      },
    };
    const mockStorage: any = {
      getObjectStream: jest.fn().mockImplementation(async () => ({
        stream: Readable.from([Buffer.from('glTF')]),
        contentLength: 4,
      })),
    };
    const mockConfigService: any = {
      get: jest.fn(() => undefined),
    };

    const controller = new PublicController(
      mockPrisma,
      mockStorage,
      {} as any,
      mockConfigService,
    );

    const res1 = buildRes();
    await controller.streamAssetFile(
      { headers: {} } as any,
      'asset-1',
      undefined,
      undefined,
      res1,
    );
    expect(mockStorage.getObjectStream).toHaveBeenCalledWith(
      'assets/org-1/asset-1/optimized.glb',
    );
    expect(res1.headers.ETag).toBeDefined();

    // Second call hits 30s publishedAssetCache and returns 304 on matching If-None-Match
    const res2 = buildRes();
    await controller.streamAssetFile(
      { headers: { 'if-none-match': res1.headers.ETag } } as any,
      'asset-1',
      undefined,
      undefined,
      res2,
    );
    expect(mockPrisma.config.findMany).toHaveBeenCalledTimes(1);
    expect(res2.status).toHaveBeenCalledWith(304);

    // variant=original forces raw storagePath
    const res3 = buildRes();
    await controller.streamAssetFile(
      { headers: {} } as any,
      'asset-1',
      'original',
      undefined,
      res3,
    );
    expect(mockStorage.getObjectStream).toHaveBeenLastCalledWith(
      'assets/org-1/asset-1/raw.glb',
    );
  });

  it('redirects to CDN_BASE_URL or presigned S3 URL when configured', async () => {
    const mockPrisma: any = {
      asset: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'asset-1',
          organizationId: 'org-1',
          storagePath: 'assets/org-1/asset-1/raw.glb',
          optimizedPath: 'assets/org-1/asset-1/optimized.glb',
          mimeType: 'model/gltf-binary',
          organization: { id: 'org-1', status: OrganizationStatus.ACTIVE },
        }),
      },
      config: {
        findMany: jest.fn().mockResolvedValue([
          {
            status: ConfigStatus.PUBLISHED,
            publishedJsonConfig: {
              assets: [{ id: 'asset-1', url: '/api/public/assets/asset-1/file' }],
            },
          },
        ]),
      },
    };
    const mockStorage: any = {
      getPresignedDownloadUrl: jest
        .fn()
        .mockResolvedValue('https://s3.example.com/signed-url'),
      getObjectStream: jest.fn(),
    };

    const cdnConfig: any = {
      get: jest.fn((key: string) =>
        key === 'CDN_BASE_URL' ? 'https://cdn.example.com/' : undefined,
      ),
    };
    const cdnController = new PublicController(
      mockPrisma,
      mockStorage,
      {} as any,
      cdnConfig,
    );
    const cdnRes = buildRes();
    await cdnController.streamAssetFile(
      { headers: {} } as any,
      'asset-1',
      undefined,
      undefined,
      cdnRes,
    );
    expect(cdnRes.redirect).toHaveBeenCalledWith(
      302,
      'https://cdn.example.com/assets/org-1/asset-1/optimized.glb',
    );
    expect(mockStorage.getObjectStream).not.toHaveBeenCalled();

    const presignedConfig: any = {
      get: jest.fn((key: string) =>
        key === 'ASSET_DELIVERY_MODE' ? 'presigned' : undefined,
      ),
    };
    const presignedController = new PublicController(
      mockPrisma,
      mockStorage,
      {} as any,
      presignedConfig,
    );
    const presignedRes = buildRes();
    await presignedController.streamAssetFile(
      { headers: {} } as any,
      'asset-1',
      undefined,
      undefined,
      presignedRes,
    );
    expect(mockStorage.getPresignedDownloadUrl).toHaveBeenCalledWith(
      'assets/org-1/asset-1/optimized.glb',
      300,
    );
    expect(presignedRes.redirect).toHaveBeenCalledWith(
      302,
      'https://s3.example.com/signed-url',
    );
  });
});
