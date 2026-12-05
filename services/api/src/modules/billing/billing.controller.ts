import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Headers,
  Req,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import type { Request } from 'express';
import { IsEnum } from 'class-validator';
import { OrganizationRole, PlanType } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgMembershipGuard } from '../organization/guards/org-membership.guard';
import { Roles } from '../organization/guards/roles.decorator';
import { AllowSuspendedOrg } from '../organization/guards/allow-suspended-org.decorator';
import { BillingService } from './billing.service';

class CheckoutDto {
  @IsEnum(PlanType)
  plan: PlanType;
}

@Controller()
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('org/:orgId/billing')
  @UseGuards(JwtAuthGuard, OrgMembershipGuard)
  @AllowSuspendedOrg()
  @Roles(
    OrganizationRole.OWNER,
    OrganizationRole.ADMIN,
    OrganizationRole.BILLING,
    OrganizationRole.MEMBER,
  )
  getOverview(@Param('orgId') orgId: string) {
    return this.billingService.getBillingOverview(orgId);
  }

  @Post('org/:orgId/billing/checkout')
  @UseGuards(JwtAuthGuard, OrgMembershipGuard)
  @AllowSuspendedOrg()
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.BILLING)
  checkout(
    @Param('orgId') orgId: string,
    @Body() dto: CheckoutDto,
    @Req() req: any,
  ) {
    return this.billingService.createCheckout(orgId, dto.plan, (req as any).user?.id);
  }

  @Post('org/:orgId/billing/portal')
  @UseGuards(JwtAuthGuard, OrgMembershipGuard)
  @AllowSuspendedOrg()
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.BILLING)
  portal(@Param('orgId') orgId: string, @Req() req: any) {
    return this.billingService.createPortalSession(orgId, (req as any).user?.id);
  }

  @Post('billing/webhook')
  webhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('stripe-signature') signature?: string,
  ) {
    const rawBody =
      req.rawBody ?? (Buffer.isBuffer(req.body) ? req.body : null);
    if (!rawBody) {
      throw new BadRequestException(
        'Raw request body is required for Stripe webhook verification.',
      );
    }
    return this.billingService.handleStripeWebhook(rawBody, signature);
  }
}
