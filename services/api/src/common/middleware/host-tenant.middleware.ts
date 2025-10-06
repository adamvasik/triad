import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class HostTenantMiddleware implements NestMiddleware {
  constructor(private prisma: PrismaService) {}

  async use(req: Request, res: Response, next: NextFunction) {
    const host = req.headers.host;

    if (host) {
      const domain = await this.prisma.domain.findUnique({
        where: { hostname: host },
        include: { organization: true },
      });

      if (domain && domain.organization) {
        (req as any).tenant = {
          orgId: domain.organization.id,
          domainId: domain.id,
        };
      }
    }

    next();
  }
}