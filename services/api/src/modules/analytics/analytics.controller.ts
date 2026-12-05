import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { OrganizationRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgMembershipGuard } from '../organization/guards/org-membership.guard';
import { Roles } from '../organization/guards/roles.decorator';
import { AnalyticsService } from './analytics.service';

@Controller('org/:orgId/analytics')
@UseGuards(JwtAuthGuard, OrgMembershipGuard)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('summary')
  @Roles(
    OrganizationRole.OWNER,
    OrganizationRole.ADMIN,
    OrganizationRole.MEMBER,
    OrganizationRole.BILLING,
  )
  getSummary(@Param('orgId') orgId: string, @Query('days') days?: string) {
    return this.analyticsService.getSummary(orgId, days ? Number(days) : 30);
  }
}
