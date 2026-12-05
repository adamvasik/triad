import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgMembershipGuard } from '../organization/guards/org-membership.guard';
import { Roles } from '../organization/guards/roles.decorator';
import { OrganizationRole } from '@prisma/client';
import { AssetsService } from './assets.service';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import {
  ConfirmPresignedUploadDto,
  CreatePresignedUploadDto,
} from './dto/asset.dto';

@Controller('org/:orgId/assets')
@UseGuards(JwtAuthGuard, OrgMembershipGuard)
export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

  @Post('upload')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.MEMBER)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 50 * 1024 * 1024 },
    }),
  )
  async uploadAsset(
    @Param('orgId') orgId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded.');
    }
    return this.assetsService.uploadAsset(orgId, file);
  }

  @Post('presign')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.MEMBER)
  createPresignedUpload(
    @Param('orgId') orgId: string,
    @Body() dto: CreatePresignedUploadDto,
  ) {
    return this.assetsService.createPresignedUpload(
      orgId,
      dto.fileName,
      dto.sizeBytes,
    );
  }

  @Post('presign/confirm')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.MEMBER)
  confirmPresignedUpload(
    @Param('orgId') orgId: string,
    @Body() dto: ConfirmPresignedUploadDto,
  ) {
    return this.assetsService.confirmPresignedUpload(
      orgId,
      dto.assetId,
      dto.fileName,
    );
  }

  @Get()
  @Roles(
    OrganizationRole.OWNER,
    OrganizationRole.ADMIN,
    OrganizationRole.MEMBER,
    OrganizationRole.BILLING,
  )
  async listAssets(
    @Param('orgId') orgId: string,
    @Query() query: PaginationQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const [items, total] = await Promise.all([
      this.assetsService.listAssets(orgId, query),
      this.assetsService.countAssets(orgId),
    ]);
    res.set('X-Total-Count', String(total));
    return items;
  }

  @Get(':assetId')
  @Roles(
    OrganizationRole.OWNER,
    OrganizationRole.ADMIN,
    OrganizationRole.MEMBER,
    OrganizationRole.BILLING,
  )
  getAsset(@Param('orgId') orgId: string, @Param('assetId') assetId: string) {
    return this.assetsService.getAsset(orgId, assetId);
  }

  @Delete(':assetId')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  deleteAsset(
    @Param('orgId') orgId: string,
    @Param('assetId') assetId: string,
    @Query('force') force: string | undefined,
    @Req() req: any,
  ) {
    return this.assetsService.deleteAsset(orgId, assetId, {
      force: force === 'true',
      actorUserId: req.user?.id,
    });
  }
}
