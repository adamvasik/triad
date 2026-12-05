import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { OrganizationService } from '../organization.service';
import { ROLES_KEY } from './roles.decorator';
import { ALLOW_SUSPENDED_ORG_KEY } from './allow-suspended-org.decorator';
import { OrganizationRole, OrganizationStatus, PlanType } from '@prisma/client';
import { isTrialExpired } from '../../billing/plan-limits.util';

@Injectable()
export class OrgMembershipGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private organizationService: OrganizationService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<OrganizationRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const allowSuspended = Boolean(
      this.reflector.getAllAndOverride<boolean>(ALLOW_SUSPENDED_ORG_KEY, [
        context.getHandler(),
        context.getClass(),
      ]),
    );

    const { user, params } = context.switchToHttp().getRequest();
    const organizationId = params?.orgId || params?.id;

    if (!user || !organizationId) {
      throw new ForbiddenException('Organization membership context is required.');
    }

    let userRole: OrganizationRole | null = null;
    let orgStatus: OrganizationStatus | undefined;
    let orgPlan: PlanType | undefined;
    let trialEndsAt: Date | null | undefined;

    if (typeof this.organizationService.getMembershipContext === 'function') {
      const ctx = await this.organizationService.getMembershipContext(
        user.id,
        organizationId,
      );
      if (ctx) {
        userRole = ctx.role;
        orgStatus = ctx.organizationStatus;
        orgPlan = ctx.plan;
        trialEndsAt = ctx.trialEndsAt;
      }
    } else {
      userRole = await this.organizationService.getMemberRole(user.id, organizationId);
    }

    if (!userRole) {
      throw new ForbiddenException('You are not a member of this organization.');
    }

    if (orgStatus === OrganizationStatus.ARCHIVED) {
      throw new ForbiddenException('This organization has been archived.');
    }

    if (orgStatus === OrganizationStatus.SUSPENDED && !allowSuspended) {
      throw new ForbiddenException(
        'This organization is suspended. Please resolve billing to restore access.',
      );
    }

    if (
      isTrialExpired({ plan: orgPlan, status: orgStatus, trialEndsAt }) &&
      !allowSuspended
    ) {
      throw new ForbiddenException(
        'Your trial period has expired. Please upgrade your plan to continue.',
      );
    }

    if (requiredRoles && requiredRoles.length > 0 && !requiredRoles.some((role) => userRole === role)) {
      throw new ForbiddenException('You do not have the required role to perform this action.');
    }

    return true;
  }
}
