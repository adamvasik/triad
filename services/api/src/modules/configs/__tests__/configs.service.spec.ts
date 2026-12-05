import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigStatus } from '@prisma/client';
import { ConfigsService, buildPergolaTemplateConfig } from '../configs.service';

describe('ConfigsService', () => {
  const mockPrisma: any = {
    asset: {
      findUnique: jest.fn(),
    },
    config: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    configVersion: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
    },
  };

  let service: ConfigsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ConfigsService(mockPrisma);
  });

  it('rejects invalid config JSON schema', async () => {
    await expect(
      service.create('org-1', {
        name: 'Broken',
        jsonConfig: { invalid: true },
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects referencing an asset owned by another organization', async () => {
    mockPrisma.asset.findUnique.mockResolvedValue({
      id: 'asset-other',
      organizationId: 'org-2',
    });

    const cfg = buildPergolaTemplateConfig('Cross Tenant Test');
    cfg.assets = [{ id: 'asset-other', type: 'glb', url: '/api/public/assets/asset-other/file' }];

    await expect(
      service.create('org-1', {
        name: 'Cross Tenant Test',
        jsonConfig: cfg as any,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('creates a pergola template with incremented version', async () => {
    mockPrisma.asset.findUnique.mockResolvedValue(null);
    mockPrisma.config.findFirst.mockResolvedValue({ version: 2 });
    mockPrisma.config.create.mockImplementation(async ({ data }: any) => ({
      id: 'cfg-3',
      ...data,
    }));

    const created = await service.createPergolaTemplate('org-1', 'My Pergola');
    expect(created.version).toBe(3);
    expect(created.name).toBe('My Pergola');
    expect(created.status).toBe('DRAFT');
  });

  it('separates draft edits from publishedJsonConfig, snapshots on publish, lists versions, and rolls back', async () => {
    const v1Json = buildPergolaTemplateConfig('Pergola v1');
    const v2DraftJson = buildPergolaTemplateConfig('Pergola v2 draft');

    mockPrisma.asset.findUnique.mockResolvedValue(null);
    mockPrisma.config.findFirst.mockResolvedValue({
      id: 'cfg-1',
      organizationId: 'org-1',
      status: ConfigStatus.PUBLISHED,
      jsonConfig: v2DraftJson,
      publishedJsonConfig: v1Json,
    });
    mockPrisma.configVersion.findFirst.mockResolvedValueOnce({ version: 1 });
    mockPrisma.configVersion.create.mockResolvedValueOnce({ id: 'ver-2', version: 2 });
    mockPrisma.config.update.mockImplementation(async ({ data }: any) => ({
      id: 'cfg-1',
      ...data,
    }));

    // Draft update only touches jsonConfig, never publishedJsonConfig
    const draftUpdated = await service.update('org-1', 'cfg-1', {
      jsonConfig: v2DraftJson as any,
    });
    expect(draftUpdated.publishedJsonConfig).toBeUndefined();

    // Publish snapshots ConfigVersion v2 and sets publishedJsonConfig
    const published = await service.publish('org-1', 'cfg-1');
    expect(mockPrisma.configVersion.create).toHaveBeenCalledWith({
      data: {
        configId: 'cfg-1',
        version: 2,
        jsonConfig: v2DraftJson,
      },
    });
    expect(published.publishedJsonConfig).toEqual(v2DraftJson);

    // List versions
    mockPrisma.configVersion.findMany.mockResolvedValueOnce([
      { id: 'ver-2', version: 2, createdAt: new Date() },
      { id: 'ver-1', version: 1, createdAt: new Date() },
    ]);
    const versions = await service.listVersions('org-1', 'cfg-1');
    expect(versions).toHaveLength(2);

    // Missing version throws NotFoundException
    mockPrisma.configVersion.findUnique.mockResolvedValueOnce(null);
    await expect(service.rollback('org-1', 'cfg-1', 99)).rejects.toThrow(
      NotFoundException,
    );

    // Rollback restores target snapshot to both jsonConfig and publishedJsonConfig for PUBLISHED config
    mockPrisma.configVersion.findUnique.mockResolvedValueOnce({
      id: 'ver-1',
      configId: 'cfg-1',
      version: 1,
      jsonConfig: v1Json,
    });
    mockPrisma.configVersion.findFirst.mockResolvedValueOnce({ version: 2 });
    mockPrisma.configVersion.create.mockResolvedValueOnce({ id: 'ver-3', version: 3 });

    const rolledBack = await service.rollback('org-1', 'cfg-1', 1);
    expect(rolledBack.jsonConfig).toEqual(v1Json);
    expect(rolledBack.publishedJsonConfig).toEqual(v1Json);
    expect(mockPrisma.configVersion.create).toHaveBeenLastCalledWith({
      data: {
        configId: 'cfg-1',
        version: 3,
        jsonConfig: v1Json,
      },
    });
  });
});
