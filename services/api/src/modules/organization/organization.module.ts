import { Module } from '@nestjs/common';
import { OrganizationService } from './organization.service';
import { OrganizationController } from './organization.controller';
import { PrismaModule } from '../../prisma/prisma.module';
import { OrgMembershipGuard } from './guards/org-membership.guard';

@Module({
  imports: [PrismaModule],
  controllers: [OrganizationController],
  providers: [OrganizationService, OrgMembershipGuard],
  exports: [OrganizationService, OrgMembershipGuard],
})
export class OrganizationModule {}
