import { Module } from '@nestjs/common';
import { DomainsController } from './domains.controller';
import { DomainsService } from './domains.service';
import { TlsProvisioningService } from './tls-provisioning.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { OrganizationModule } from '../organization/organization.module';

@Module({
  imports: [PrismaModule, OrganizationModule],
  controllers: [DomainsController],
  providers: [DomainsService, TlsProvisioningService],
  exports: [DomainsService, TlsProvisioningService],
})
export class DomainsModule {}
