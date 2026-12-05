import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { OrganizationRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgMembershipGuard } from '../organization/guards/org-membership.guard';
import { Roles } from '../organization/guards/roles.decorator';
import { DomainsService } from './domains.service';
import { CreateDomainDto, VerifyDomainDto } from './dto/domain.dto';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

@Controller('org/:orgId/domains')
@UseGuards(JwtAuthGuard, OrgMembershipGuard)
export class DomainsController {
  constructor(private readonly domainsService: DomainsService) {}

  @Post()
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  create(@Param('orgId') orgId: string, @Body() dto: CreateDomainDto) {
    return this.domainsService.create(orgId, dto);
  }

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
      this.domainsService.findAll(orgId, query),
      this.domainsService.count(orgId),
    ]);
    res.set('X-Total-Count', String(total));
    return items;
  }

  @Post(':domainId/verify')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  verify(
    @Param('orgId') orgId: string,
    @Param('domainId') domainId: string,
    @Body() dto: VerifyDomainDto,
  ) {
    return this.domainsService.verify(orgId, domainId, !!dto?.devBypass);
  }

  @Post(':domainId/tls-sync')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  syncTlsStatus(
    @Param('orgId') orgId: string,
    @Param('domainId') domainId: string,
  ) {
    return this.domainsService.syncTlsStatus(orgId, domainId);
  }

  @Delete(':domainId')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  remove(@Param('orgId') orgId: string, @Param('domainId') domainId: string) {
    return this.domainsService.remove(orgId, domainId);
  }
}
