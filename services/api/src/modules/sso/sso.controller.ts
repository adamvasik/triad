import {
  Body,
  Controller,
  Get,
  Ip,
  Param,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { OrganizationRole, type User } from '@prisma/client';
import { makeToken } from '@triad/utils/crypto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { OrgMembershipGuard } from '../organization/guards/org-membership.guard';
import { Roles } from '../organization/guards/roles.decorator';
import { UpsertSsoConnectionDto } from './dto/sso.dto';
import { SsoService } from './sso.service';

@Controller()
export class SsoController {
  constructor(
    private readonly ssoService: SsoService,
    private readonly configService: ConfigService,
  ) {}

  @Get('org/:orgId/sso')
  @UseGuards(JwtAuthGuard, OrgMembershipGuard)
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  getConnection(@Param('orgId') orgId: string) {
    return this.ssoService.getConnection(orgId);
  }

  @Put('org/:orgId/sso')
  @UseGuards(JwtAuthGuard, OrgMembershipGuard)
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN)
  upsertConnection(
    @Param('orgId') orgId: string,
    @Body() dto: UpsertSsoConnectionDto,
    @GetUser() user: User,
  ) {
    return this.ssoService.upsertConnection(orgId, dto, user?.id);
  }

  @Get('auth/sso/discover')
  discover(@Query('email') email?: string) {
    return this.ssoService.discoverByEmail(email);
  }

  @Get('auth/sso/:orgId/login')
  async login(@Param('orgId') orgId: string, @Res() res: Response) {
    const redirectUrl = await this.ssoService.buildAuthorizeRedirectUrl(orgId);
    res.redirect(302, redirectUrl);
  }

  @Get('auth/sso/:orgId/callback')
  async callback(
    @Param('orgId') orgId: string,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Ip() ip: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { refreshToken, redirectUrl } = await this.ssoService.handleCallback(
      orgId,
      code,
      state,
      ip,
      req.headers['user-agent'],
    );

    const isProduction = this.configService.get('NODE_ENV') === 'production';
    const maxAge =
      parseInt(this.configService.get('REFRESH_TOKEN_TTL_DAYS', '14'), 10) *
      24 *
      60 *
      60 *
      1000;

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: this.configService.get<string>('REFRESH_COOKIE_PATH', '/'),
      maxAge,
    });
    res.cookie('csrfToken', makeToken(16), {
      httpOnly: false,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge,
    });

    res.redirect(302, redirectUrl);
  }
}
