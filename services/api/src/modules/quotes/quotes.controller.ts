import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { OrganizationRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgMembershipGuard } from '../organization/guards/org-membership.guard';
import { Roles } from '../organization/guards/roles.decorator';
import { QuotesService } from './quotes.service';
import { UpdateQuoteStatusDto } from './dto/quote.dto';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

@Controller('org/:orgId/quotes')
@UseGuards(JwtAuthGuard, OrgMembershipGuard)
export class QuotesController {
  constructor(private readonly quotesService: QuotesService) {}

  @Get()
  @Roles(
    OrganizationRole.OWNER,
    OrganizationRole.ADMIN,
    OrganizationRole.MEMBER,
    OrganizationRole.BILLING,
  )
  async findAll(
    @Param('orgId') orgId: string,
    @Query() query: PaginationQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const [items, total] = await Promise.all([
      this.quotesService.findAll(orgId, query),
      this.quotesService.count(orgId),
    ]);
    res.set('X-Total-Count', String(total));
    return items;
  }

  @Get(':quoteId')
  @Roles(
    OrganizationRole.OWNER,
    OrganizationRole.ADMIN,
    OrganizationRole.MEMBER,
    OrganizationRole.BILLING,
  )
  findOne(@Param('orgId') orgId: string, @Param('quoteId') quoteId: string) {
    return this.quotesService.findOne(orgId, quoteId);
  }

  @Patch(':quoteId')
  @Roles(OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.MEMBER)
  updateStatus(
    @Param('orgId') orgId: string,
    @Param('quoteId') quoteId: string,
    @Body() dto: UpdateQuoteStatusDto,
  ) {
    return this.quotesService.updateStatus(orgId, quoteId, dto.status);
  }

  @Get(':quoteId/pdf')
  @Roles(
    OrganizationRole.OWNER,
    OrganizationRole.ADMIN,
    OrganizationRole.MEMBER,
    OrganizationRole.BILLING,
  )
  async downloadPdf(
    @Param('orgId') orgId: string,
    @Param('quoteId') quoteId: string,
    @Res() res: Response,
  ) {
    const pdfBuffer = await this.quotesService.getQuotePdfBuffer(quoteId, orgId);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="quote-${quoteId}.pdf"`,
      'Content-Length': pdfBuffer.length,
    });
    res.send(pdfBuffer);
  }
}
