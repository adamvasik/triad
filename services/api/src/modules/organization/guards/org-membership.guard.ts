import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { OrganizationService } from '../organization.service';
import { ROLES_KEY } from './roles.decorator';
import { OrganizationRole } from '@prisma/client';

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

    if (!requiredRoles) {
      return true;
    }

    const { user, params } = context.switchToHttp().getRequest();
    const organizationId = params.id;

    if (!user || !organizationId) {
      return false;
    }

    const userRole = await this.organizationService.getMemberRole(user.id, organizationId);

    if (!userRole || !requiredRoles.some((role) => userRole === role)) {
      throw new ForbiddenException('You do not have the required role to perform this action.');
    }

    return true;
  }
}