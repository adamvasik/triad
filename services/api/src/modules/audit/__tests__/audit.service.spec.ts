import { AuditService } from '../audit.service';

describe('AuditService', () => {
  it('records audit log entries and handles missing/failing models gracefully', async () => {
    const mockPrisma: any = {
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: 'aud-1' }),
        findMany: jest.fn().mockResolvedValue([{ id: 'aud-1', action: 'config.published' }]),
        count: jest.fn().mockResolvedValue(1),
      },
    };

    const service = new AuditService(mockPrisma);
    await service.record({
      organizationId: 'org-1',
      actorUserId: 'u-1',
      action: 'config.published',
      targetType: 'Config',
      targetId: 'cfg-1',
    });

    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: 'org-1',
        actorUserId: 'u-1',
        action: 'config.published',
        targetType: 'Config',
        targetId: 'cfg-1',
      }),
    });

    const items = await service.list('org-1');
    expect(items).toHaveLength(1);
    expect(await service.count('org-1')).toBe(1);

    mockPrisma.auditLog.create.mockRejectedValueOnce(new Error('db write err'));
    await expect(
      service.record({
        organizationId: 'org-1',
        action: 'asset.deleted',
        targetType: 'Asset',
      }),
    ).resolves.toBeUndefined();
  });
});
