import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '../../../common/enums/user-role.enum';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { User } from '@prisma/client';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles) {
      return true; // No roles specified, so access is granted
    }

    const { user }: { user: User & { roles: { role: { name: string } }[] } } = context.switchToHttp().getRequest();

    if (!user || !user.roles) {
      return false; // User object or roles not found
    }

    return requiredRoles.some((role) =>
      user.roles.some((userRole) => userRole.role.name === role),
    );
  }
}