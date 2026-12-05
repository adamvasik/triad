import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { OrganizationStatus, VerificationStatus } from '@prisma/client';

export interface ResolvedTenant {
  orgId: string;
  domainId: string;
  configId: string;
  hostname: string;
}

interface CacheEntry {
  tenant: ResolvedTenant | null;
  expiresAt: number;
}

const CACHE_TTL_MS = 30_000;
const CACHE_MAX_ENTRIES = 2000;
const tenantCache = new Map<string, CacheEntry>();

export function invalidateTenantCache(hostname?: string): void {
  if (hostname) {
    tenantCache.delete(hostname.trim().toLowerCase());
  } else {
    tenantCache.clear();
  }
}

@Injectable()
export class HostTenantMiddleware implements NestMiddleware {
  constructor(private readonly prisma: PrismaService) {}

  async use(req: Request, _res: Response, next: NextFunction) {
    const reqPath = req.path || req.originalUrl || '';
    if (
      reqPath === '/health' ||
      reqPath.startsWith('/health/') ||
      reqPath === '/v1/health' ||
      reqPath.startsWith('/v1/health/')
    ) {
      next();
      return;
    }

    const rawHost = req.headers.host;
    if (rawHost) {
      const hostname = rawHost.split(':')[0].trim().toLowerCase();
      const now = Date.now();
      const cached = tenantCache.get(hostname);

      if (cached && cached.expiresAt > now) {
        if (cached.tenant) {
          (req as any).tenant = cached.tenant;
        }
        next();
        return;
      }

      const domain = await this.prisma.domain.findUnique({
        where: { hostname },
        include: {
          organization: {
            select: { id: true, status: true },
          },
        },
      });

      let resolved: ResolvedTenant | null = null;
      if (
        domain &&
        domain.verificationStatus === VerificationStatus.VERIFIED &&
        domain.organization &&
        domain.organization.status !== OrganizationStatus.SUSPENDED &&
        domain.organization.status !== OrganizationStatus.ARCHIVED
      ) {
        resolved = {
          orgId: domain.organization.id,
          domainId: domain.id,
          configId: domain.configId,
          hostname: domain.hostname,
        };
        (req as any).tenant = resolved;
      }

      if (tenantCache.size >= CACHE_MAX_ENTRIES) {
        tenantCache.clear();
      }
      tenantCache.set(hostname, {
        tenant: resolved,
        expiresAt: now + CACHE_TTL_MS,
      });
    }

    next();
  }
}
