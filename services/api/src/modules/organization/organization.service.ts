import { Injectable, NotFoundException, ForbiddenException, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Organization, Prisma, OrganizationRole } from '@prisma/client';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { JoinOrganizationDto } from './dto/join-organization.dto';

@Injectable()
export class OrganizationService {
  constructor(private prisma: PrismaService) {}

  async create(createOrganizationDto: CreateOrganizationDto, userId: string): Promise<Organization> {
    return this.prisma.$transaction(async (prisma) => {
      const organization = await prisma.organization.create({
        data: {
          name: createOrganizationDto.name,
          plan: 'TRIAL',
          status: 'IN_TRIAL',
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
    return this.prisma.organization.update({
      where: { id },
      data: updateOrganizationDto,
    });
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

  async addMember(organizationId: string, userId: string, role: OrganizationRole, requesterId: string) {
    const requesterMembership = await this.prisma.organizationMembership.findUnique({
        where: {
            userId_organizationId: {
                userId: requesterId,
                organizationId,
            },
        },
    });

    if (!requesterMembership || (requesterMembership.role !== 'OWNER' && requesterMembership.role !== 'ADMIN')) {
        throw new ForbiddenException('You do not have permission to add members to this organization.');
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

  async updateMemberRole(organizationId: string, memberId: string, role: OrganizationRole) {
    return this.prisma.organizationMembership.update({
      where: {
        userId_organizationId: {
          userId: memberId,
          organizationId,
        },
      },
      data: { role },
    });
  }

  async removeMember(organizationId: string, memberId: string) {
    const membership = await this.prisma.organizationMembership.findUnique({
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

    if (membership.role === 'OWNER') {
        const owners = await this.prisma.organizationMembership.count({
            where: {
                organizationId,
                role: 'OWNER',
            },
        });

        if (owners <= 1) {
            throw new ForbiddenException('Cannot remove the last owner of the organization.');
        }
    }
    
    return this.prisma.organizationMembership.delete({
      where: {
        userId_organizationId: {
          userId: memberId,
          organizationId,
        },
      },
    });
  }

  async join(joinOrganizationDto: JoinOrganizationDto, userId: string): Promise<Organization> {
    const invitation = await this.prisma.invitation.findUnique({
      where: {
        token: joinOrganizationDto.invitationCode,
        expiresAt: {
          gt: new Date(),
        },
      },
    });

    if (!invitation) {
      throw new BadRequestException('Invalid or expired invitation code.');
    }

    return this.prisma.$transaction(async (prisma) => {
      await prisma.organizationMembership.create({
        data: {
          organizationId: invitation.organizationId,
          userId,
          role: invitation.role,
        },
      });

      await prisma.invitation.update({
        where: {
          id: invitation.id,
        },
        data: {
          acceptedAt: new Date(),
        },
      });

      return prisma.organization.findUnique({
        where: {
          id: invitation.organizationId,
        },
      });
    });
  }
}