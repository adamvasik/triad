import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { OrganizationRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgMembershipGuard } from '../organization/guards/org-membership.guard';
import { Roles } from '../organization/guards/roles.decorator';
import { ConfigsService } from './configs.service';
import {
  CreateConfigDto,
  CreateTemplateConfigDto,
  UpdateConfigDto,
  RollbackConfigDto,
} from './dto/config.dto';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

@Controller('org/:orgId/configs')
@UseGuards(JwtAuthGuard, OrgMembershipGuard)
export class ConfigsController {
  constructor(private readonly configsService: ConfigsService) {}

  @Post()
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.MEMBER)
  create(@Param('orgId') orgId: string, @Body() dto: CreateConfigDto) {
    return this.configsService.create(orgId, dto);
  }

  @Post('template/pergola')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.MEMBER)
  createPergolaTemplate(
    @Param('orgId') orgId: string,
    @Body() body: CreateTemplateConfigDto,
  ) {
    return this.configsService.createPergolaTemplate(orgId, body?.name);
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
      this.configsService.findAll(orgId, query),
      this.configsService.count(orgId),
    ]);
    res.set('X-Total-Count', String(total));
    return items;
  }

  @Get(':configId')
  @Roles(
    OrganizationRole.OWNER,
    OrganizationRole.ADMIN,
    OrganizationRole.MEMBER,
    OrganizationRole.BILLING,
  )
  findOne(@Param('orgId') orgId: string, @Param('configId') configId: string) {
    return this.configsService.findOne(orgId, configId);
  }

  @Patch(':configId')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.MEMBER)
  update(
    @Param('orgId') orgId: string,
    @Param('configId') configId: string,
    @Body() dto: UpdateConfigDto,
  ) {
    return this.configsService.update(orgId, configId, dto);
  }

  @Post(':configId/publish')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.MEMBER)
  publish(
    @Param('orgId') orgId: string,
    @Param('configId') configId: string,
    @Req() req: any,
  ) {
    return this.configsService.publish(orgId, configId, req.user?.id);
  }

  @Post(':configId/unpublish')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.MEMBER)
  unpublish(@Param('orgId') orgId: string, @Param('configId') configId: string) {
    return this.configsService.unpublish(orgId, configId);
  }

  @Post(':configId/clone')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.MEMBER)
  clone(@Param('orgId') orgId: string, @Param('configId') configId: string) {
    return this.configsService.clone(orgId, configId);
  }

  @Get(':configId/versions')
  @Roles(
    OrganizationRole.OWNER,
    OrganizationRole.ADMIN,
    OrganizationRole.MEMBER,
    OrganizationRole.BILLING,
  )
  listVersions(@Param('orgId') orgId: string, @Param('configId') configId: string) {
    return this.configsService.listVersions(orgId, configId);
  }

  @Post(':configId/rollback')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.MEMBER)
  rollback(
    @Param('orgId') orgId: string,
    @Param('configId') configId: string,
    @Body() dto: RollbackConfigDto,
    @Req() req: any,
  ) {
    return this.configsService.rollback(orgId, configId, dto.version, req.user?.id);
  }

  @Delete(':configId')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  remove(
    @Param('orgId') orgId: string,
    @Param('configId') configId: string,
    @Req() req: any,
  ) {
    return this.configsService.remove(orgId, configId, req.user?.id);
  }
}
