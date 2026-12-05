import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VerificationStatus, TlsStatus } from '@prisma/client';
import { resolveTxt, resolveCname } from 'node:dns/promises';
import { PrismaService } from '../../prisma/prisma.service';
import { makeToken } from '@triad/utils/crypto';
import { CreateDomainDto } from './dto/domain.dto';
import { getPlanLimits } from '../billing/plan-limits.util';
import { PaginationQueryDto, normalizePagination } from '../../common/dto/pagination.dto';
import { TlsProvisioningService } from './tls-provisioning.service';
import { invalidateTenantCache } from '../../common/middleware/host-tenant.middleware';

const RFC1123_HOSTNAME_RE =
  /^(?!-)(?:[a-z0-9-]{1,63}(?<!-)\.)+[a-z]{2,63}$/;
const LOCAL_DEV_HOSTNAME_RE =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)?localhost$/;

const RESERVED_HOSTNAMES = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  'edge.triad.dev',
  'api.triad.dev',
  'admin.triad.dev',
  'app.triad.dev',
]);

@Injectable()
export class DomainsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Optional() private readonly tlsProvisioning?: TlsProvisioningService,
  ) {}

  private isProduction(): boolean {
    return (
      this.configService.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production'
    );
  }

  private validateHostname(hostname: string) {
    const isProd = this.isProduction();
    const cnameTarget = this.configService
      .get<string>('PLATFORM_CNAME_TARGET', 'edge.triad.dev')
      .trim()
      .toLowerCase();

    const blockedList = (this.configService.get<string>('BLOCKED_DOMAIN_HOSTNAMES') || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (
      RESERVED_HOSTNAMES.has(hostname) ||
      hostname === cnameTarget ||
      blockedList.includes(hostname) ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      throw new BadRequestException(`Hostname "${hostname}" is reserved and cannot be registered.`);
    }

    if (hostname.endsWith('.localhost')) {
      if (isProd || !LOCAL_DEV_HOSTNAME_RE.test(hostname)) {
        throw new BadRequestException(`Invalid hostname "${hostname}".`);
      }
      return;
    }

    if (!RFC1123_HOSTNAME_RE.test(hostname) || hostname.length > 253) {
      throw new BadRequestException(`Invalid hostname "${hostname}".`);
    }
  }

  private withInstructions(domain: any) {
    const cnameTarget = this.configService.get<string>(
      'PLATFORM_CNAME_TARGET',
      'edge.triad.dev',
    );
    return {
      ...domain,
      dnsInstructions: {
        txtHost: `_triad-verify.${domain.hostname}`,
        txtValue: domain.verificationToken,
        cnameHost: domain.hostname,
        cnameTarget,
      },
    };
  }

  private async assertDomainQuota(orgId: string, hostname: string): Promise<void> {
    if (
      !this.isProduction() &&
      (hostname.endsWith('.localhost') || hostname === 'localhost')
    ) {
      return;
    }
    if (
      typeof this.prisma.organization?.findUnique !== 'function' ||
      typeof this.prisma.domain?.count !== 'function'
    ) {
      return;
    }
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { plan: true },
    });
    if (!org) return;

    const limits = getPlanLimits(org.plan);
    const currentCount = await this.prisma.domain.count({
      where: { organizationId: orgId },
    });
    if (currentCount >= limits.domains) {
      throw new ForbiddenException(
        `Your ${org.plan} plan allows up to ${limits.domains} custom domain(s). Upgrade your plan to add more.`,
      );
    }
  }

  async create(orgId: string, dto: CreateDomainDto) {
    const hostname = dto.hostname.trim().toLowerCase();
    this.validateHostname(hostname);
    await this.assertDomainQuota(orgId, hostname);

    const config = await this.prisma.config.findFirst({
      where: { id: dto.configId, organizationId: orgId },
    });
    if (!config) {
      throw new NotFoundException('Target configurator not found in this organization.');
    }

    const existing = await this.prisma.domain.findUnique({
      where: { hostname },
    });
    if (existing) {
      throw new ConflictException(`Domain "${hostname}" is already registered.`);
    }

    const verificationToken = `triad-verify-${makeToken(16)}`;
    const domain = await this.prisma.domain.create({
      data: {
        hostname,
        organizationId: orgId,
        configId: config.id,
        verificationToken,
        verificationStatus: VerificationStatus.PENDING,
        tlsStatus: TlsStatus.PENDING,
      },
      include: {
        config: { select: { id: true, name: true, status: true } },
      },
    });

    return this.withInstructions(domain);
  }

  async findAll(orgId: string, query?: PaginationQueryDto) {
    const { take, skip } = normalizePagination(query);
    const domains = await this.prisma.domain.findMany({
      where: { organizationId: orgId },
      include: {
        config: { select: { id: true, name: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
      take,
      skip,
    });
    return domains.map((d) => this.withInstructions(d));
  }

  async count(orgId: string): Promise<number> {
    return typeof this.prisma.domain?.count === 'function'
      ? this.prisma.domain.count({ where: { organizationId: orgId } })
      : 0;
  }

  async verify(orgId: string, domainId: string, devBypass = false) {
    const domain = await this.prisma.domain.findFirst({
      where: { id: domainId, organizationId: orgId },
    });
    if (!domain) {
      throw new NotFoundException('Domain not found.');
    }

    const isProd = this.isProduction();
    const allowDevVerify =
      !isProd &&
      this.configService.get<string>('ALLOW_DEV_DOMAIN_VERIFY', 'false') === 'true';

    if (devBypass && !allowDevVerify) {
      throw new ForbiddenException(
        'Development domain verification bypass is disabled.',
      );
    }

    const isLocalHost =
      domain.hostname.endsWith('.localhost') ||
      domain.hostname.endsWith('.local') ||
      domain.hostname === 'localhost';

    let verified = false;
    let verificationMethod = 'dns-txt';
    const expectedCnameTarget = this.configService
      .get<string>('PLATFORM_CNAME_TARGET', 'edge.triad.dev')
      .trim()
      .toLowerCase()
      .replace(/\.$/, '');
    const requireCname =
      this.configService.get<string>('REQUIRE_CNAME_VERIFICATION', 'true') !== 'false';

    if (allowDevVerify && (devBypass || isLocalHost)) {
      verified = true;
      verificationMethod = 'dev-bypass';
    } else {
      let txtMatched = false;
      const candidates = [`_triad-verify.${domain.hostname}`, domain.hostname];
      for (const recordHost of candidates) {
        try {
          const txtRecords = await resolveTxt(recordHost);
          const flattened = txtRecords.map((chunks) => chunks.join(''));
          if (domain.verificationToken && flattened.includes(domain.verificationToken)) {
            txtMatched = true;
            break;
          }
        } catch {
          // DNS record not found on this host; continue checking
        }
      }

      if (txtMatched && requireCname) {
        try {
          const cnameRecords = await resolveCname(domain.hostname);
          const normalized = cnameRecords.map((c) =>
            c.trim().toLowerCase().replace(/\.$/, ''),
          );
          verified = normalized.includes(expectedCnameTarget);
        } catch {
          verified = false;
        }
        if (!verified) {
          await this.prisma.domain.update({
            where: { id: domain.id },
            data: {
              verificationStatus: VerificationStatus.FAILED,
            },
          });
          throw new BadRequestException(
            `DNS CNAME verification failed for ${domain.hostname}. Point CNAME record "${domain.hostname}" to "${expectedCnameTarget}".`,
          );
        }
        verificationMethod = 'dns-txt+cname';
      } else {
        verified = txtMatched;
      }
    }

    if (!verified) {
      await this.prisma.domain.update({
        where: { id: domain.id },
        data: {
          verificationStatus: VerificationStatus.FAILED,
        },
      });
      throw new BadRequestException(
        `DNS TXT verification failed for ${domain.hostname}. Add TXT record "_triad-verify.${domain.hostname}" = "${domain.verificationToken}".`,
      );
    }

    let nextTlsStatus: TlsStatus = isProd ? TlsStatus.PENDING : TlsStatus.ISSUED;
    if (verificationMethod === 'dev-bypass') {
      nextTlsStatus = TlsStatus.ISSUED;
    } else if (this.tlsProvisioning) {
      const tlsResult = await this.tlsProvisioning.provisionCertificate(domain.hostname);
      nextTlsStatus = tlsResult.status;
    }

    const updated = await this.prisma.domain.update({
      where: { id: domain.id },
      data: {
        verificationStatus: VerificationStatus.VERIFIED,
        tlsStatus: nextTlsStatus,
      },
      include: {
        config: { select: { id: true, name: true, status: true } },
      },
    });

    invalidateTenantCache(domain.hostname);

    return {
      ...this.withInstructions(updated),
      verificationMethod,
    };
  }

  async syncTlsStatus(orgId: string, domainId: string) {
    const domain = await this.prisma.domain.findFirst({
      where: { id: domainId, organizationId: orgId },
    });
    if (!domain) {
      throw new NotFoundException('Domain not found.');
    }
    if (domain.verificationStatus !== VerificationStatus.VERIFIED) {
      throw new BadRequestException('Verify domain DNS before checking TLS status.');
    }

    const nextTlsStatus = this.tlsProvisioning
      ? await this.tlsProvisioning.getCertificateStatus(domain.hostname)
      : domain.tlsStatus;

    const updated = await this.prisma.domain.update({
      where: { id: domain.id },
      data: { tlsStatus: nextTlsStatus },
      include: {
        config: { select: { id: true, name: true, status: true } },
      },
    });

    invalidateTenantCache(domain.hostname);
    return this.withInstructions(updated);
  }

  async remove(orgId: string, domainId: string) {
    const domain = await this.prisma.domain.findFirst({
      where: { id: domainId, organizationId: orgId },
    });
    if (!domain) {
      throw new NotFoundException('Domain not found.');
    }
    await this.tlsProvisioning?.deleteCertificate(domain.hostname).catch(() => undefined);
    await this.prisma.domain.delete({ where: { id: domain.id } });
    invalidateTenantCache(domain.hostname);
    return { deleted: true, id: domain.id };
  }
}
