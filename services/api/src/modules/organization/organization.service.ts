import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  Organization,
  OrganizationRole,
  OrganizationStatus,
  PlanType,
  Prisma,
} from '@prisma/client';
import { add } from 'date-fns';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { JoinOrganizationDto } from './dto/join-organization.dto';
import { makeToken } from '@triad/utils/crypto';
import { assertSafeWebhookUrl } from '../../common/security/ssrf.util';
import { MailService } from '../mail/mail.service';
import { AuditService } from '../audit/audit.service';
import {
  getPlanLimits,
  MAX_TRIAL_ORGS_PER_USER,
  planHasFeature,
  TRIAL_DURATION_DAYS,
} from '../billing/plan-limits.util';

@Injectable()
export class OrganizationService {
  constructor(
    private prisma: PrismaService,
    @Optional() private readonly mailService?: MailService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  async create(createOrganizationDto: CreateOrganizationDto, userId: string): Promise<Organization> {
    if (typeof this.prisma.organization?.count === 'function') {
      const trialOrgCount = await this.prisma.organization.count({
        where: {
          plan: PlanType.TRIAL,
          status: { not: OrganizationStatus.ARCHIVED },
          memberships: {
            some: { userId, role: OrganizationRole.OWNER },
          },
        },
      });
      if (trialOrgCount >= MAX_TRIAL_ORGS_PER_USER) {
        throw new ForbiddenException(
          'Free trial workspace limit reached. Upgrade an existing workspace to create more.',
        );
      }
    }

    return this.prisma.$transaction(async (prisma) => {
      const organization = await prisma.organization.create({
        data: {
          name: createOrganizationDto.name,
          plan: PlanType.TRIAL,
          status: OrganizationStatus.IN_TRIAL,
          trialEndsAt: add(new Date(), { days: TRIAL_DURATION_DAYS }),
        },
      });

      await prisma.organizationMembership.create({
        data: {
          organizationId: organization.id,
          userId,
          role: 'OWNER',
        },
      });

      return organization;
    });
  }

  async findAllForUser(userId: string): Promise<Organization[]> {
    return this.prisma.organization.findMany({
      where: {
        status: { not: OrganizationStatus.ARCHIVED },
        memberships: {
          some: {
            userId,
          },
        },
      },
    });
  }

  async findOne(id: string): Promise<Organization | null> {
    return this.prisma.organization.findUnique({
      where: { id },
    });
  }

  async update(id: string, updateOrganizationDto: UpdateOrganizationDto): Promise<Organization> {
    const data: Prisma.OrganizationUpdateInput = {};

    if (updateOrganizationDto.name !== undefined) {
      data.name = updateOrganizationDto.name;
    }

    if (updateOrganizationDto.webhookUrl !== undefined) {
      if (updateOrganizationDto.webhookUrl === null || updateOrganizationDto.webhookUrl === '') {
        data.webhookUrl = null;
      } else {
        const org = await this.prisma.organization.findUnique({
          where: { id },
          select: { plan: true, webhookSecret: true },
        });
        if (!org) {
          throw new NotFoundException('Organization not found.');
        }
        if (org.plan && !planHasFeature(org.plan, 'webhooks')) {
          throw new ForbiddenException('Lead webhooks require the Pro plan or higher.');
        }
        await assertSafeWebhookUrl(updateOrganizationDto.webhookUrl, { allowHttpInDev: true });
        data.webhookUrl = updateOrganizationDto.webhookUrl;
        if (!org.webhookSecret) {
          data.webhookSecret = `whsec_${makeToken(24)}`;
        }
      }
    }

    return this.prisma.organization.update({
      where: { id },
      data,
    });
  }

  async rotateWebhookSecret(
    orgId: string,
    actorUserId?: string,
  ): Promise<{ webhookSecret: string }> {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { plan: true },
    });
    if (!org) {
      throw new NotFoundException('Organization not found.');
    }
    if (org.plan && !planHasFeature(org.plan, 'webhooks')) {
      throw new ForbiddenException('Lead webhooks require the Pro plan or higher.');
    }
    const webhookSecret = `whsec_${makeToken(24)}`;
    await this.prisma.organization.update({
      where: { id: orgId },
      data: { webhookSecret },
    });
    await this.auditService?.record({
      organizationId: orgId,
      actorUserId,
      action: 'webhook_secret.rotated',
      targetType: 'Organization',
      targetId: orgId,
    });
    return { webhookSecret };
  }

  async remove(id: string): Promise<Organization> {
    return this.prisma.organization.update({
      where: { id },
      data: { status: 'ARCHIVED' },
    });
  }

  async getMemberRole(userId: string, organizationId: string): Promise<OrganizationRole | null> {
    const membership = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId,
        },
      },
    });
    return membership?.role ?? null;
  }

  async getMembershipContext(
    userId: string,
    organizationId: string,
  ): Promise<{
    role: OrganizationRole;
    organizationStatus: OrganizationStatus;
    plan?: PlanType;
    trialEndsAt?: Date | null;
  } | null> {
    const membership = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId,
        },
      },
      include: {
        organization: {
          select: { status: true, plan: true, trialEndsAt: true },
        },
      },
    });
    if (!membership) return null;
    return {
      role: membership.role,
      organizationStatus: membership.organization.status,
      plan: membership.organization.plan,
      trialEndsAt: membership.organization.trialEndsAt,
    };
  }

  async addMember(
    organizationId: string,
    userId: string,
    role: OrganizationRole,
    requesterId: string,
  ) {
    const requesterMembership = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId: requesterId,
          organizationId,
        },
      },
    });

    if (
      !requesterMembership ||
      (requesterMembership.role !== 'OWNER' && requesterMembership.role !== 'ADMIN')
    ) {
      throw new ForbiddenException(
        'You do not have permission to add members to this organization.',
      );
    }

    if (role === OrganizationRole.OWNER && requesterMembership.role !== OrganizationRole.OWNER) {
      throw new ForbiddenException('Only organization owners can assign the OWNER role.');
    }

    const existingMembership = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId,
        },
      },
    });

    if (existingMembership) {
      throw new ConflictException('User is already a member of this organization.');
    }

    return this.prisma.organizationMembership.create({
      data: {
        organizationId,
        userId,
        role,
      },
    });
  }

  async getMembers(organizationId: string) {
    return this.prisma.organizationMembership.findMany({
      where: { organizationId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });
  }

  async updateMemberRole(
    organizationId: string,
    memberId: string,
    role: OrganizationRole,
    requesterId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      if (requesterId) {
        const requesterMembership = await tx.organizationMembership.findUnique({
          where: {
            userId_organizationId: {
              userId: requesterId,
              organizationId,
            },
          },
        });

        if (
          !requesterMembership ||
          (requesterMembership.role !== OrganizationRole.OWNER &&
            requesterMembership.role !== OrganizationRole.ADMIN)
        ) {
          throw new ForbiddenException(
            'You do not have permission to update member roles in this organization.',
          );
        }

        const targetMembership = await tx.organizationMembership.findUnique({
          where: {
            userId_organizationId: {
              userId: memberId,
              organizationId,
            },
          },
        });

        if (!targetMembership) {
          throw new NotFoundException('Membership not found.');
        }

        if (
          requesterMembership.role !== OrganizationRole.OWNER &&
          (targetMembership.role === OrganizationRole.OWNER ||
            role === OrganizationRole.OWNER)
        ) {
          throw new ForbiddenException(
            'Only organization owners can modify or assign the OWNER role.',
          );
        }

        if (
          targetMembership.role === OrganizationRole.OWNER &&
          role !== OrganizationRole.OWNER
        ) {
          const owners = await tx.organizationMembership.count({
            where: {
              organizationId,
              role: OrganizationRole.OWNER,
            },
          });
          if (owners <= 1) {
            throw new ForbiddenException('Cannot demote the last owner of the organization.');
          }
        }
      } else {
        const targetMembership = await tx.organizationMembership.findUnique({
          where: {
            userId_organizationId: {
              userId: memberId,
              organizationId,
            },
          },
        });

        if (!targetMembership) {
          throw new NotFoundException('Membership not found.');
        }

        if (
          targetMembership.role === OrganizationRole.OWNER &&
          role !== OrganizationRole.OWNER
        ) {
          const owners = await tx.organizationMembership.count({
            where: {
              organizationId,
              role: OrganizationRole.OWNER,
            },
          });
          if (owners <= 1) {
            throw new ForbiddenException('Cannot demote the last owner of the organization.');
          }
        }
      }

      const updated = await tx.organizationMembership.update({
        where: {
          userId_organizationId: {
            userId: memberId,
            organizationId,
          },
        },
        data: { role },
      });

      return updated;
    }).then(async (res) => {
      await this.auditService?.record({
        organizationId,
        actorUserId: requesterId,
        action: 'member.role_updated',
        targetType: 'OrganizationMembership',
        targetId: memberId,
        metadata: { role },
      });
      return res;
    });
  }

  async removeMember(organizationId: string, memberId: string, requesterId?: string) {
    return this.prisma.$transaction(async (tx) => {
      if (requesterId) {
        const requesterMembership = await tx.organizationMembership.findUnique({
          where: {
            userId_organizationId: {
              userId: requesterId,
              organizationId,
            },
          },
        });

        if (
          !requesterMembership ||
          (requesterMembership.role !== OrganizationRole.OWNER &&
            requesterMembership.role !== OrganizationRole.ADMIN)
        ) {
          throw new ForbiddenException(
            'You do not have permission to remove members from this organization.',
          );
        }
      }

      const membership = await tx.organizationMembership.findUnique({
        where: {
          userId_organizationId: {
            userId: memberId,
            organizationId,
          },
        },
      });

      if (!membership) {
        throw new NotFoundException('Membership not found.');
      }

      if (membership.role === OrganizationRole.OWNER) {
        if (requesterId) {
          const requesterMembership = await tx.organizationMembership.findUnique({
            where: {
              userId_organizationId: {
                userId: requesterId,
                organizationId,
              },
            },
          });
          if (requesterMembership?.role !== OrganizationRole.OWNER) {
            throw new ForbiddenException('Only organization owners can remove an owner.');
          }
        }

        const owners = await tx.organizationMembership.count({
          where: {
            organizationId,
            role: OrganizationRole.OWNER,
          },
        });

        if (owners <= 1) {
          throw new ForbiddenException('Cannot remove the last owner of the organization.');
        }
      }

      return tx.organizationMembership.delete({
        where: {
          userId_organizationId: {
            userId: memberId,
            organizationId,
          },
        },
      });
    }).then(async (res) => {
      await this.auditService?.record({
        organizationId,
        actorUserId: requesterId,
        action: 'member.removed',
        targetType: 'OrganizationMembership',
        targetId: memberId,
      });
      return res;
    });
  }

  async join(joinOrganizationDto: JoinOrganizationDto, userId: string): Promise<Organization> {
    const invitation = await this.prisma.invitation.findUnique({
      where: {
        token: joinOrganizationDto.invitationCode,
      },
    });

    if (
      !invitation ||
      invitation.acceptedAt !== null ||
      invitation.expiresAt <= new Date()
    ) {
      throw new BadRequestException('Invalid or expired invitation code.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    if (!user) {
      throw new NotFoundException('User not found.');
    }

    if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new ForbiddenException(
        'This invitation belongs to a different email address.',
      );
    }

    return this.prisma.$transaction(async (prisma) => {
      const claimed = await prisma.invitation.updateMany({
        where: {
          id: invitation.id,
          acceptedAt: null,
        },
        data: {
          acceptedAt: new Date(),
        },
      });

      if (claimed.count !== 1) {
        throw new BadRequestException('Invitation has already been used.');
      }

      const existingMembership = await prisma.organizationMembership.findUnique({
        where: {
          userId_organizationId: {
            userId,
            organizationId: invitation.organizationId,
          },
        },
      });

      if (existingMembership) {
        throw new ConflictException('User is already a member of this organization.');
      }

      if (
        typeof prisma.organization?.findUnique === 'function' &&
        typeof prisma.organizationMembership?.count === 'function'
      ) {
        const org = await prisma.organization.findUnique({
          where: { id: invitation.organizationId },
          select: { plan: true },
        });
        if (org?.plan) {
          const limits = getPlanLimits(org.plan);
          const memberCount = await prisma.organizationMembership.count({
            where: { organizationId: invitation.organizationId },
          });
          if (memberCount >= limits.seats) {
            throw new ForbiddenException(
              `Seat limit (${limits.seats}) reached for your ${org.plan} plan.`,
            );
          }
        }
      }

      await prisma.organizationMembership.create({
        data: {
          organizationId: invitation.organizationId,
          userId,
          role: invitation.role,
        },
      });

      return prisma.organization.findUniqueOrThrow({
        where: {
          id: invitation.organizationId,
        },
      });
    });
  }

  async createInvitation(
    organizationId: string,
    email: string,
    role: OrganizationRole,
    inviterId: string,
  ) {
    if (!email) {
      throw new BadRequestException('Email is required.');
    }

    const inviterMembership = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId: inviterId,
          organizationId,
        },
      },
    });

    if (
      !inviterMembership ||
      (inviterMembership.role !== OrganizationRole.OWNER &&
        inviterMembership.role !== OrganizationRole.ADMIN)
    ) {
      throw new ForbiddenException(
        'You do not have permission to invite members to this organization.',
      );
    }

    if (role === OrganizationRole.OWNER && inviterMembership.role !== OrganizationRole.OWNER) {
      throw new ForbiddenException('Only organization owners can assign the OWNER role.');
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (typeof this.prisma.organizationMembership?.findFirst === 'function') {
      const existingMember = await this.prisma.organizationMembership.findFirst({
        where: {
          organizationId,
          user: { email: normalizedEmail },
        },
      });
      if (existingMember) {
        throw new ConflictException('User is already a member of this organization.');
      }
    }

    if (
      typeof this.prisma.organization?.findUnique === 'function' &&
      typeof this.prisma.organizationMembership?.count === 'function'
    ) {
      const org = await this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { plan: true },
      });
      if (org?.plan) {
        const limits = getPlanLimits(org.plan);
        const memberCount = await this.prisma.organizationMembership.count({
          where: { organizationId },
        });
        const pendingCount =
          typeof this.prisma.invitation?.count === 'function'
            ? await this.prisma.invitation.count({
                where: {
                  organizationId,
                  acceptedAt: null,
                  expiresAt: { gt: new Date() },
                },
              })
            : 0;
        if (memberCount + pendingCount >= limits.seats) {
          throw new ForbiddenException(
            `Seat limit (${limits.seats}) reached for your ${org.plan} plan.`,
          );
        }
      }
    }

    const token = makeToken(16);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invitation = await this.prisma.invitation.upsert({
      where: {
        email_organizationId: { email: normalizedEmail, organizationId },
      },
      update: {
        role,
        token,
        expiresAt,
        acceptedAt: null,
        inviterId,
      },
      create: {
        email: normalizedEmail,
        organizationId,
        role,
        token,
        expiresAt,
        inviterId,
      },
    });

    if (this.mailService) {
      const [org, inviter] = await Promise.all([
        this.prisma.organization.findUnique({
          where: { id: organizationId },
          select: { name: true },
        }),
        this.prisma.user.findUnique({
          where: { id: inviterId },
          select: { email: true },
        }),
      ]);
      this.mailService
        .sendOrganizationInvite(
          normalizedEmail,
          org?.name || 'Triad Workspace',
          inviter?.email || 'A teammate',
          token,
          role,
        )
        .catch(() => undefined);
    }

    await this.auditService?.record({
      organizationId,
      actorUserId: inviterId,
      action: 'invitation.created',
      targetType: 'Invitation',
      targetId: invitation.id,
      metadata: { email: normalizedEmail, role },
    });

    return invitation;
  }

  async listInvitations(organizationId: string) {
    return this.prisma.invitation.findMany({
      where: { organizationId, acceptedAt: null },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        createdAt: true,
        acceptedAt: true,
        inviterId: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
