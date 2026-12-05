import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
  HttpCode,
  HttpStatus,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { OrganizationService } from './organization.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { JoinOrganizationDto } from './dto/join-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { AuthGuard } from '@nestjs/passport';
import { InviteMemberDto } from './dto/invite-member.dto';
import { UpdateMembershipDto } from './dto/update-membership.dto';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { OrgMembershipGuard } from './guards/org-membership.guard';
import { Roles } from './guards/roles.decorator';
import { OrganizationRole } from '@prisma/client';
import { UserRole } from '../../common/enums/user-role.enum';

@Controller('org')
@UseGuards(AuthGuard('jwt'))
export class OrganizationController {
  constructor(private readonly organizationService: OrganizationService) {}

  @Post()
  create(@Body() createOrganizationDto: CreateOrganizationDto, @Req() req: any) {
    return this.organizationService.create(createOrganizationDto, req.user.id);
  }

  @Post('join')
  @HttpCode(HttpStatus.OK)
  join(@Body() joinOrganizationDto: JoinOrganizationDto, @Req() req: any) {
    return this.organizationService.join(joinOrganizationDto, req.user.id);
  }

  @Get()
  findAll(@Req() req: any) {
    return this.organizationService.findAllForUser(req.user.id);
  }

  @Get(':id')
  @UseGuards(OrgMembershipGuard)
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.MEMBER)
  findOne(@Param('id') id: string) {
    return this.organizationService.findOne(id);
  }

  @Patch(':id')
  @UseGuards(OrgMembershipGuard)
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  update(@Param('id') id: string, @Body() updateOrganizationDto: UpdateOrganizationDto) {
    return this.organizationService.update(id, updateOrganizationDto);
  }

  @Post(':id/webhook-secret/rotate')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OrgMembershipGuard)
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  rotateWebhookSecret(@Param('id') id: string, @Req() req: any) {
    return this.organizationService.rotateWebhookSecret(id, req.user?.id);
  }

  @Delete(':id')
  @UseGuards(OrgMembershipGuard)
  @Roles(OrganizationRole.OWNER)
  remove(@Param('id') id: string) {
    return this.organizationService.remove(id);
  }

  @Post(':id/members')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OrgMembershipGuard)
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  addMember(@Param('id') id: string, @Body() inviteMemberDto: InviteMemberDto, @Req() req: any) {
    const isGlobalAdmin = Boolean(
      req.user?.roles?.some((r: any) => r?.role?.name === UserRole.ADMIN),
    );
    if (!isGlobalAdmin) {
      throw new ForbiddenException(
        'Direct member addition is disabled. Send an organization invitation instead.',
      );
    }
    if (!inviteMemberDto.userId) {
      throw new BadRequestException('userId is required.');
    }
    return this.organizationService.addMember(
      id,
      inviteMemberDto.userId,
      inviteMemberDto.role,
      req.user.id,
    );
  }

  @Get(':id/members')
  @UseGuards(OrgMembershipGuard)
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.MEMBER)
  getMembers(@Param('id') id: string) {
    return this.organizationService.getMembers(id);
  }

  @Patch(':id/members/:memberId')
  @UseGuards(OrgMembershipGuard)
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  updateMemberRole(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @Body() updateDto: UpdateMembershipDto,
    @Req() req: any,
  ) {
    return this.organizationService.updateMemberRole(
      id,
      memberId,
      updateDto.role,
      req.user.id,
    );
  }

  @Delete(':id/members/:memberId')
  @UseGuards(OrgMembershipGuard)
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  removeMember(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @Req() req: any,
  ) {
    return this.organizationService.removeMember(id, memberId, req.user.id);
  }

  @Post(':id/invitations')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OrgMembershipGuard)
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  createInvitation(
    @Param('id') id: string,
    @Body() body: CreateInvitationDto,
    @Req() req: any,
  ) {
    return this.organizationService.createInvitation(
      id,
      body.email,
      body.role || OrganizationRole.MEMBER,
      req.user.id,
    );
  }

  @Get(':id/invitations')
  @UseGuards(OrgMembershipGuard)
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  listInvitations(@Param('id') id: string) {
    return this.organizationService.listInvitations(id);
  }
}
