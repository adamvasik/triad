import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  PaginationQueryDto,
  normalizePagination,
} from '../../common/dto/pagination.dto';

export interface RecordAuditInput {
  organizationId: string;
  actorUserId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, any>;
  ip?: string | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(input: RecordAuditInput): Promise<void> {
    if (typeof (this.prisma as any).auditLog?.create !== 'function') {
      return;
    }
    try {
      await (this.prisma as any).auditLog.create({
        data: {
          organizationId: input.organizationId,
          actorUserId: input.actorUserId ?? null,
          action: input.action,
          targetType: input.targetType,
          targetId: input.targetId ?? null,
          metadata: input.metadata ?? undefined,
          ip: input.ip ?? null,
        },
      });
    } catch (err: any) {
      this.logger.warn(
        `Failed to write audit log (${input.action}): ${err?.message || String(err)}`,
      );
    }
  }

  async list(orgId: string, query?: PaginationQueryDto) {
    if (typeof (this.prisma as any).auditLog?.findMany !== 'function') {
      return [];
    }
    const { take, skip } = normalizePagination(query);
    return (this.prisma as any).auditLog.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
      take,
      skip,
    });
  }

  async count(orgId: string): Promise<number> {
    if (typeof (this.prisma as any).auditLog?.count !== 'function') {
      return 0;
    }
    return (this.prisma as any).auditLog.count({
      where: { organizationId: orgId },
    });
  }
}
