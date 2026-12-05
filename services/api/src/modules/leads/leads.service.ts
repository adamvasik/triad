import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PaginationQueryDto, normalizePagination } from '../../common/dto/pagination.dto';

@Injectable()
export class LeadsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(orgId: string, query?: PaginationQueryDto) {
    const { take, skip } = normalizePagination(query);
    return this.prisma.lead.findMany({
      where: { organizationId: orgId },
      include: {
        quote: true,
      },
      orderBy: { createdAt: 'desc' },
      take,
      skip,
    });
  }

  async count(orgId: string): Promise<number> {
    return typeof this.prisma.lead?.count === 'function'
      ? this.prisma.lead.count({ where: { organizationId: orgId } })
      : 0;
  }

  async findOne(orgId: string, leadId: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id: leadId, organizationId: orgId },
      include: {
        quote: true,
      },
    });
    if (!lead) {
      throw new NotFoundException('Lead not found.');
    }
    return lead;
  }
}
