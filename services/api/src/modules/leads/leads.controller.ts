import { Controller, Get, Param, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { OrganizationRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgMembershipGuard } from '../organization/guards/org-membership.guard';
import { Roles } from '../organization/guards/roles.decorator';
import { LeadsService } from './leads.service';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

@Controller('org/:orgId/leads')
@UseGuards(JwtAuthGuard, OrgMembershipGuard)
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Get()
  @Roles(
    OrganizationRole.OWNER,
    OrganizationRole.ADMIN,
    OrganizationRole.MEMBER,
    OrganizationRole.BILLING,
  )
  async findAll(
    @Param('orgId') orgId: string,
    @Query() query: PaginationQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const [items, total] = await Promise.all([
      this.leadsService.findAll(orgId, query),
      this.leadsService.count(orgId),
    ]);
    res.set('X-Total-Count', String(total));
    return items;
  }

  @Get(':leadId')
  @Roles(
    OrganizationRole.OWNER,
    OrganizationRole.ADMIN,
    OrganizationRole.MEMBER,
    OrganizationRole.BILLING,
  )
  findOne(@Param('orgId') orgId: string, @Param('leadId') leadId: string) {
    return this.leadsService.findOne(orgId, leadId);
  }
}
