import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { OrganizationRole, OrganizationStatus, PlanType } from '@prisma/client';
import { OrganizationService } from '../organization.service';
import { OrganizationController } from '../organization.controller';
import { OrgMembershipGuard } from '../guards/org-membership.guard';

describe('OrganizationService & OrgMembershipGuard security', () => {
  const mockPrisma: any = {
    organizationMembership: {
      findUnique: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      create: jest.fn(),
    },
    invitation: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    organization: {
      findUniqueOrThrow: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(async (fn: any) => fn(mockPrisma)),
  };

  let service: OrganizationService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new OrganizationService(mockPrisma);
  });

  it('blocks ADMIN from promoting a member to OWNER', async () => {
    mockPrisma.organizationMembership.findUnique
      .mockResolvedValueOnce({ userId: 'admin-1', role: OrganizationRole.ADMIN })
      .mockResolvedValueOnce({ userId: 'member-1', role: OrganizationRole.MEMBER });

    await expect(
      service.updateMemberRole('org-1', 'member-1', OrganizationRole.OWNER, 'admin-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks demoting the last OWNER', async () => {
    mockPrisma.organizationMembership.findUnique
      .mockResolvedValueOnce({ userId: 'owner-1', role: OrganizationRole.OWNER })
      .mockResolvedValueOnce({ userId: 'owner-1', role: OrganizationRole.OWNER });
    mockPrisma.organizationMembership.count.mockResolvedValue(1);

    await expect(
      service.updateMemberRole('org-1', 'owner-1', OrganizationRole.ADMIN, 'owner-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks ADMIN from removing an OWNER', async () => {
    mockPrisma.organizationMembership.findUnique
      .mockResolvedValueOnce({ userId: 'admin-1', role: OrganizationRole.ADMIN })
      .mockResolvedValueOnce({ userId: 'owner-1', role: OrganizationRole.OWNER })
      .mockResolvedValueOnce({ userId: 'admin-1', role: OrganizationRole.ADMIN });

    await expect(service.removeMember('org-1', 'owner-1', 'admin-1')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('rejects already-accepted invitation tokens and email mismatches on join', async () => {
    mockPrisma.invitation.findUnique.mockResolvedValueOnce({
      id: 'inv-1',
      email: 'invited@example.com',
      organizationId: 'org-1',
      role: OrganizationRole.MEMBER,
      expiresAt: new Date(Date.now() + 60_000),
      acceptedAt: new Date(),
    });

    await expect(
      service.join({ invitationCode: 'tok-1' }, 'user-1'),
    ).rejects.toThrow(BadRequestException);

    mockPrisma.invitation.findUnique.mockResolvedValueOnce({
      id: 'inv-2',
      email: 'invited@example.com',
      organizationId: 'org-1',
      role: OrganizationRole.MEMBER,
      expiresAt: new Date(Date.now() + 60_000),
      acceptedAt: null,
    });
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'user-2',
      email: 'attacker@example.com',
    });

    await expect(
      service.join({ invitationCode: 'tok-2' }, 'user-2'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('listInvitations uses select that excludes plaintext token', async () => {
    mockPrisma.invitation.findMany.mockResolvedValue([]);
    await service.listInvitations('org-1');

    const arg = mockPrisma.invitation.findMany.mock.calls[0][0];
    expect(arg.select).toBeDefined();
    expect(arg.select.token).toBeUndefined();
  });

  it('OrgMembershipGuard fails closed when @Roles metadata is omitted', async () => {
    const reflector: any = { getAllAndOverride: jest.fn(() => undefined) };
    const orgSvc: any = { getMemberRole: jest.fn().mockResolvedValue(null) };
    const guard = new OrgMembershipGuard(reflector, orgSvc);

    const ctx: any = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 'u-1' },
          params: { id: 'org-1' },
        }),
      }),
    };

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('OrgMembershipGuard blocks ARCHIVED and SUSPENDED orgs unless @AllowSuspendedOrg() is set', async () => {
    const makeCtx = () => ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 'u-1' },
          params: { orgId: 'org-1' },
        }),
      }),
    });

    const orgSvc: any = {
      getMembershipContext: jest.fn(),
    };

    const reflectorNormal: any = {
      getAllAndOverride: jest.fn((key: string) =>
        key === 'roles' ? [OrganizationRole.OWNER] : false,
      ),
    };
    const guardNormal = new OrgMembershipGuard(reflectorNormal, orgSvc);

    orgSvc.getMembershipContext.mockResolvedValueOnce({
      role: OrganizationRole.OWNER,
      organizationStatus: OrganizationStatus.ARCHIVED,
    });
    await expect(guardNormal.canActivate(makeCtx() as any)).rejects.toThrow(
      ForbiddenException,
    );

    orgSvc.getMembershipContext.mockResolvedValueOnce({
      role: OrganizationRole.OWNER,
      organizationStatus: OrganizationStatus.SUSPENDED,
    });
    await expect(guardNormal.canActivate(makeCtx() as any)).rejects.toThrow(
      ForbiddenException,
    );

    const reflectorAllowSuspended: any = {
      getAllAndOverride: jest.fn((key: string) =>
        key === 'roles' ? [OrganizationRole.OWNER] : true,
      ),
    };
    const guardAllowSuspended = new OrgMembershipGuard(
      reflectorAllowSuspended,
      orgSvc,
    );

    orgSvc.getMembershipContext.mockResolvedValueOnce({
      role: OrganizationRole.OWNER,
      organizationStatus: OrganizationStatus.SUSPENDED,
    });
    await expect(guardAllowSuspended.canActivate(makeCtx() as any)).resolves.toBe(true);

    orgSvc.getMembershipContext.mockResolvedValueOnce({
      role: OrganizationRole.OWNER,
      organizationStatus: OrganizationStatus.ARCHIVED,
    });
    await expect(guardAllowSuspended.canActivate(makeCtx() as any)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('OrganizationController.addMember rejects non-global-admin callers with ForbiddenException', () => {
    const controller = new OrganizationController(service);
    expect(() =>
      controller.addMember(
        'org-1',
        { userId: 'victim-1', role: OrganizationRole.MEMBER } as any,
        { user: { id: 'owner-1', roles: [{ role: { name: 'OWNER' } }] } },
      ),
    ).toThrow(ForbiddenException);
  });

  it('enforces trial org creation cap, seat limits, webhook plan gating, and expired trials', async () => {
    mockPrisma.organization.count.mockResolvedValueOnce(3);
    await expect(
      service.create({ name: '4th Trial Org' }, 'user-1'),
    ).rejects.toThrow(ForbiddenException);

    mockPrisma.organization.findUnique.mockResolvedValueOnce({
      plan: PlanType.TRIAL,
      webhookSecret: null,
    });
    await expect(
      service.update('org-1', { webhookUrl: 'https://93.184.216.34/hook' }),
    ).rejects.toThrow(ForbiddenException);

    mockPrisma.organizationMembership.findUnique.mockResolvedValueOnce({
      userId: 'owner-1',
      role: OrganizationRole.OWNER,
    });
    mockPrisma.organizationMembership.findFirst = jest.fn().mockResolvedValueOnce(null);
    mockPrisma.organization.findUnique.mockResolvedValueOnce({ plan: PlanType.TRIAL });
    mockPrisma.organizationMembership.count.mockResolvedValueOnce(2);
    await expect(
      service.createInvitation('org-1', 'new@example.com', OrganizationRole.MEMBER, 'owner-1'),
    ).rejects.toThrow(ForbiddenException);

    const orgSvc: any = {
      getMembershipContext: jest.fn().mockResolvedValue({
        role: OrganizationRole.OWNER,
        organizationStatus: OrganizationStatus.IN_TRIAL,
        plan: PlanType.TRIAL,
        trialEndsAt: new Date(Date.now() - 60_000),
      }),
    };
    const reflector: any = {
      getAllAndOverride: jest.fn((key: string) =>
        key === 'roles' ? [OrganizationRole.OWNER] : false,
      ),
    };
    const guard = new OrgMembershipGuard(reflector, orgSvc);
    await expect(
      guard.canActivate({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: { id: 'u-1' }, params: { orgId: 'org-1' } }),
        }),
      } as any),
    ).rejects.toThrow(ForbiddenException);
  });
});
