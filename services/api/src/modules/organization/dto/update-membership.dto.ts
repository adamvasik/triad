import { IsEnum } from 'class-validator';
import { OrganizationRole } from '@prisma/client';

export class UpdateMembershipDto {
  @IsEnum(OrganizationRole)
  role: OrganizationRole;
}