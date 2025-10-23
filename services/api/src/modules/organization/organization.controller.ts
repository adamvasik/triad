import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Req, HttpCode, HttpStatus } from '@nestjs/common';
import { OrganizationService } from './organization.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { JoinOrganizationDto } from './dto/join-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { AuthGuard } from '@nestjs/passport';
import { InviteMemberDto } from './dto/invite-member.dto';
import { UpdateMembershipDto } from './dto/update-membership.dto';
import { OrgMembershipGuard } from './guards/org-membership.guard';
import { Roles } from './guards/roles.decorator';
import { OrganizationRole } from '@prisma/client';

@Controller('org')
@UseGuards(AuthGuard('jwt'))
export class OrganizationController {
  constructor(private readonly organizationService: OrganizationService) {}

  @Post()
  create(@Body() createOrganizationDto: CreateOrganizationDto, @Req() req) {
    return this.organizationService.create(createOrganizationDto, req.user.id);
  }

  @Post('join')
  @HttpCode(HttpStatus.OK)
  join(@Body() joinOrganizationDto: JoinOrganizationDto, @Req() req) {
    return this.organizationService.join(joinOrganizationDto, req.user.id);
  }

  @Get()
  findAll(@Req() req) {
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
  addMember(@Param('id') id: string, @Body() inviteMemberDto: InviteMemberDto, @Req() req) {
    // In a real app, you'd look up the user by email or invite them
    // For now, we assume userId is passed in the DTO for simplicity
    if (!inviteMemberDto.userId) {
        throw new Error('UserId is required for this simplified implementation.');
    }
    return this.organizationService.addMember(id, inviteMemberDto.userId, inviteMemberDto.role, req.user.id);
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
  updateMemberRole(@Param('id') id: string, @Param('memberId') memberId: string, @Body() updateDto: UpdateMembershipDto) {
    return this.organizationService.updateMemberRole(id, memberId, updateDto.role);
  }

  @Delete(':id/members/:memberId')
  @UseGuards(OrgMembershipGuard)
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  removeMember(@Param('id') id: string, @Param('memberId') memberId: string) {
    return this.organizationService.removeMember(id, memberId);
  }
}