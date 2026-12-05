import {
  Injectable,
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
  ForbiddenException,
  Optional,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ConfigStatus,
  OrganizationRole,
  OrganizationStatus,
  QuoteStatus,
} from '@prisma/client';
import { computeAuthoritativePrice, Config } from '@triad/config';
import * as crypto from 'crypto';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { JobQueue } from '../queues/job.queue';
import { CreatePublicQuoteDto } from './dto/quote.dto';
import {
  resolveSigningSecret,
  signScopedToken,
  verifyScopedToken,
} from '../../common/security/signed-token.util';
import { assertSafeWebhookUrl } from '../../common/security/ssrf.util';
import { MailService } from '../mail/mail.service';
import { PaginationQueryDto, normalizePagination } from '../../common/dto/pagination.dto';
import { planHasFeature } from '../billing/plan-limits.util';

@Injectable()
export class QuotesService {
  private readonly logger = new Logger(QuotesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly jobQueue: JobQueue,
    @Optional() private readonly configService?: ConfigService,
    @Optional() private readonly mailService?: MailService,
  ) {}

  signQuotePdfUrl(quoteId: string, orgId: string, expiresAt?: Date | null): string {
    const ttlSeconds = expiresAt
      ? Math.max(300, Math.floor((expiresAt.getTime() - Date.now()) / 1000))
      : 30 * 24 * 60 * 60;
    const token = signScopedToken(
      'quote-pdf',
      quoteId,
      orgId,
      ttlSeconds,
      resolveSigningSecret(this.configService),
    );
    return `/api/public/quotes/${quoteId}/pdf?token=${encodeURIComponent(token)}`;
  }

  async createPublicQuote(
    dto: CreatePublicQuoteDto,
    tenant?: { orgId: string; configId?: string },
  ) {
    const targetConfigId = tenant?.configId || dto.configId;
    if (!targetConfigId) {
      throw new BadRequestException('A published configurator ID or verified domain is required.');
    }

    const configRecord = await this.prisma.config.findFirst({
      where: {
        id: targetConfigId,
        ...(tenant?.orgId ? { organizationId: tenant.orgId } : {}),
      },
      include: {
        organization: true,
      },
    });

    if (!configRecord) {
      throw new NotFoundException('Configurator not found.');
    }

    if (
      configRecord.organization.status === OrganizationStatus.SUSPENDED ||
      configRecord.organization.status === OrganizationStatus.ARCHIVED
    ) {
      throw new NotFoundException('Configurator not found.');
    }

    if (configRecord.status !== ConfigStatus.PUBLISHED) {
      throw new BadRequestException('Quotes can only be generated for published configurators.');
    }

    const jsonConfig = ((configRecord as any).publishedJsonConfig ??
      configRecord.jsonConfig) as unknown as Config;
    let priceResult;
    try {
      priceResult = computeAuthoritativePrice(jsonConfig, dto.fields);
    } catch (err: any) {
      throw new BadRequestException(err?.message || 'Invalid configurator field values.');
    }

    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const { lead, quote } = await this.prisma.$transaction(async (tx) => {
      const createdLead = await tx.lead.create({
        data: {
          organizationId: configRecord.organizationId,
          customerInfo: dto.customerInfo as any,
          configSnapshot: jsonConfig as any,
          fieldsSnapshot: priceResult.fields as any,
        },
      });

      const createdQuote = await tx.quote.create({
        data: {
          organizationId: configRecord.organizationId,
          leadId: createdLead.id,
          configId: configRecord.id,
          totalPriceCents: priceResult.total_cents,
          currency: priceResult.currency,
          lineItems: priceResult.breakdown as any,
          status: QuoteStatus.SENT,
          expiresAt,
        },
      });

      return { lead: createdLead, quote: createdQuote };
    });

    const pdfEnabled =
      !configRecord.organization.plan ||
      planHasFeature(configRecord.organization.plan, 'pdf_export');

    let pdfUrl: string | undefined;
    if (pdfEnabled) {
      const pdfKey = `quotes/${configRecord.organizationId}/${quote.id}/quote.pdf`;
      await this.jobQueue.enqueuePdfGeneration({
        quoteId: quote.id,
        orgId: configRecord.organizationId,
        leadId: lead.id,
        configName: configRecord.name,
        customerInfo: dto.customerInfo as any,
        fields: priceResult.fields,
        lineItems: priceResult.breakdown,
        totalPriceCents: priceResult.total_cents,
        currency: priceResult.currency,
      });
      await this.prisma.quote.update({
        where: { id: quote.id },
        data: { pdfPath: pdfKey },
      });
      pdfUrl = this.signQuotePdfUrl(quote.id, configRecord.organizationId, quote.expiresAt);
    }

    if (jsonConfig.assets?.[0]?.id) {
      const firstAsset = jsonConfig.assets[0];
      const urlMatch = firstAsset.url?.match(/\/assets\/([^/]+)\/file/);
      const candidateAssetId = urlMatch?.[1] || firstAsset.id;
      let dbAsset: { id: string; storagePath: string } | null = null;
      if (
        candidateAssetId &&
        typeof (this.prisma as any).asset?.findFirst === 'function'
      ) {
        dbAsset = await (this.prisma as any).asset.findFirst({
          where: {
            id: candidateAssetId,
            organizationId: configRecord.organizationId,
          },
          select: { id: true, storagePath: true },
        });
      }

      await this.jobQueue.enqueueThumbnailGeneration({
        quoteId: quote.id,
        assetId: dbAsset?.id || firstAsset.id,
        orgId: configRecord.organizationId,
        configId: configRecord.id,
        storagePath: dbAsset?.storagePath,
        fields: priceResult.fields,
        title: configRecord.name,
      });
    }

    // Fire optional organization webhook asynchronously when plan supports webhooks
    const webhooksEnabled =
      !configRecord.organization.plan ||
      planHasFeature(configRecord.organization.plan, 'webhooks');
    if (configRecord.organization.webhookUrl && webhooksEnabled) {
      this.dispatchWebhook(
        configRecord.organization.webhookUrl,
        {
          event: 'quote.created',
          quoteId: quote.id,
          leadId: lead.id,
          configId: configRecord.id,
          totalPriceCents: priceResult.total_cents,
          currency: priceResult.currency,
          customerInfo: dto.customerInfo,
          fields: priceResult.fields,
        },
        { secret: (configRecord.organization as any).webhookSecret },
      ).catch((err) =>
        this.logger.warn(
          `Webhook delivery failed for org ${configRecord.organizationId}: ${String(err)}`,
        ),
      );
    }

    const formattedTotal = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: quote.currency || 'EUR',
    }).format(quote.totalPriceCents / 100);

    if (
      this.mailService &&
      typeof dto.customerInfo?.email === 'string' &&
      dto.customerInfo.email.trim()
    ) {
      const publicApiBase = this.configService?.get<string>('PUBLIC_API_URL')?.trim();
      const adminUiHost = this.configService?.get<string>('ADMIN_UI_HOST')?.trim();
      let absolutePdfUrl: string | undefined;
      if (pdfUrl && publicApiBase) {
        const base = publicApiBase.replace(/\/$/, '');
        const directPath =
          base.endsWith('/v1') || base.endsWith('/api')
            ? pdfUrl.replace(/^\/api/, '')
            : pdfUrl.replace(/^\/api\//, '/v1/');
        absolutePdfUrl = `${base}${directPath}`;
      } else if (pdfUrl && adminUiHost) {
        absolutePdfUrl = `${adminUiHost.replace(/\/$/, '')}${pdfUrl}`;
      }

      this.mailService
        .sendQuoteConfirmation(dto.customerInfo.email.trim(), {
          quoteId: quote.id,
          productName: configRecord.name,
          totalFormatted: formattedTotal,
          orgName: configRecord.organization.name,
          pdfUrl: absolutePdfUrl,
        })
        .catch(() => undefined);
    }

    if (
      this.mailService &&
      typeof (this.mailService as any).sendMerchantQuoteNotification === 'function' &&
      typeof (this.prisma as any).organizationMembership?.findMany === 'function'
    ) {
      const adminUiHost = (
        this.configService?.get<string>('ADMIN_UI_HOST') || 'http://localhost:3000'
      ).replace(/\/$/, '');
      const adminQuoteUrl = `${adminUiHost}/quotes`;

      (this.prisma as any).organizationMembership
        .findMany({
          where: {
            organizationId: configRecord.organizationId,
            role: { in: [OrganizationRole.OWNER, OrganizationRole.ADMIN] },
          },
          include: {
            user: { select: { email: true } },
          },
        })
        .then((members: Array<{ user?: { email?: string | null } }>) => {
          const emails = Array.from(
            new Set(
              (members || [])
                .map((m) => m?.user?.email?.trim())
                .filter((e): e is string => Boolean(e)),
            ),
          );
          return Promise.all(
            emails.map((recipient) =>
              this.mailService!.sendMerchantQuoteNotification(recipient, {
                quoteId: quote.id,
                productName: configRecord.name,
                totalFormatted: formattedTotal,
                orgName: configRecord.organization.name,
                customerName:
                  typeof dto.customerInfo?.name === 'string'
                    ? dto.customerInfo.name
                    : undefined,
                customerEmail:
                  typeof dto.customerInfo?.email === 'string'
                    ? dto.customerInfo.email
                    : undefined,
                customerPhone:
                  typeof dto.customerInfo?.phone === 'string'
                    ? dto.customerInfo.phone
                    : undefined,
                customerCompany:
                  typeof dto.customerInfo?.company === 'string'
                    ? dto.customerInfo.company
                    : undefined,
                adminQuoteUrl,
              }),
            ),
          );
        })
        .catch(() => undefined);
    }

    return {
      quoteId: quote.id,
      leadId: lead.id,
      configId: configRecord.id,
      totalPriceCents: quote.totalPriceCents,
      currency: quote.currency,
      lineItems: priceResult.breakdown,
      derived: priceResult.derived,
      fields: priceResult.fields,
      expiresAt: quote.expiresAt,
      pdfUrl,
    };
  }

  async dispatchWebhook(
    url: string,
    payload: Record<string, any>,
    options?: { secret?: string | null; maxAttempts?: number; baseDelayMs?: number },
  ) {
    await assertSafeWebhookUrl(url, { allowHttpInDev: true });

    const rawBody = JSON.stringify(payload);
    const maxAttempts = Math.max(1, options?.maxAttempts ?? 3);
    const baseDelayMs = Math.max(0, options?.baseDelayMs ?? 500);

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const timestamp = Math.floor(Date.now() / 1000);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Triad-Timestamp': String(timestamp),
      };
      if (options?.secret) {
        const sig = crypto
          .createHmac('sha256', options.secret)
          .update(`${timestamp}.${rawBody}`)
          .digest('hex');
        headers['X-Triad-Signature'] = `t=${timestamp},v1=${sig}`;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      let shouldRetry = false;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers,
          body: rawBody,
          redirect: 'error',
          signal: controller.signal,
        });
        if (res.ok) {
          return;
        }
        shouldRetry = res.status === 429 || res.status >= 500;
        this.logger.warn(
          `Webhook endpoint returned HTTP ${res.status} (attempt ${attempt}/${maxAttempts})`,
        );
        if (!shouldRetry || attempt === maxAttempts) {
          return;
        }
      } catch (err) {
        if (attempt === maxAttempts) {
          throw err;
        }
        shouldRetry = true;
      } finally {
        clearTimeout(timer);
      }

      if (shouldRetry && attempt < maxAttempts && baseDelayMs > 0) {
        const delayMs = baseDelayMs * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  async findAll(orgId: string, query?: PaginationQueryDto) {
    const { take, skip } = normalizePagination(query);
    return this.prisma.quote.findMany({
      where: { organizationId: orgId },
      include: {
        lead: true,
      },
      orderBy: { createdAt: 'desc' },
      take,
      skip,
    });
  }

  async count(orgId: string): Promise<number> {
    return typeof this.prisma.quote?.count === 'function'
      ? this.prisma.quote.count({ where: { organizationId: orgId } })
      : 0;
  }

  async findOne(orgId: string, quoteId: string) {
    const quote = await this.prisma.quote.findFirst({
      where: { id: quoteId, organizationId: orgId },
      include: { lead: true },
    });
    if (!quote) {
      throw new NotFoundException('Quote not found.');
    }
    return quote;
  }

  async updateStatus(orgId: string, quoteId: string, status: QuoteStatus) {
    const existing = await this.findOne(orgId, quoteId);
    return this.prisma.quote.update({
      where: { id: existing.id },
      data: { status },
      include: { lead: true },
    });
  }

  async getPublicQuotePdfBuffer(quoteId: string, token?: string): Promise<Buffer> {
    if (!token) {
      throw new UnauthorizedException(
        'A valid signed token is required to download this quote PDF.',
      );
    }

    const quote = await this.prisma.quote.findUnique({
      where: { id: quoteId },
      include: {
        lead: true,
        organization: true,
      },
    });
    if (!quote) {
      throw new NotFoundException('Quote not found.');
    }

    if (
      quote.organization?.status === OrganizationStatus.SUSPENDED ||
      quote.organization?.status === OrganizationStatus.ARCHIVED
    ) {
      throw new NotFoundException('Quote not found.');
    }

    if (
      quote.organization?.plan &&
      !planHasFeature(quote.organization.plan, 'pdf_export')
    ) {
      throw new ForbiddenException(
        'PDF quote exports require the Starter plan or higher.',
      );
    }

    const isValid = verifyScopedToken(
      token,
      'quote-pdf',
      quote.id,
      quote.organizationId,
      resolveSigningSecret(this.configService),
    );

    if (!isValid) {
      throw new ForbiddenException('Invalid or expired quote download token.');
    }

    if (quote.pdfPath) {
      try {
        return await this.storage.getObjectBuffer(quote.pdfPath);
      } catch {
        // Worker PDF not yet generated or storage unavailable; generate on-the-fly below
      }
    }

    return this.renderPdfBuffer(quote);
  }

  async getQuotePdfBuffer(quoteId: string, orgId?: string): Promise<Buffer> {
    const quote = await this.prisma.quote.findFirst({
      where: {
        id: quoteId,
        ...(orgId ? { organizationId: orgId } : {}),
      },
      include: {
        lead: true,
        organization: true,
      },
    });
    if (!quote) {
      throw new NotFoundException('Quote not found.');
    }

    if (
      quote.organization?.plan &&
      !planHasFeature(quote.organization.plan, 'pdf_export')
    ) {
      throw new ForbiddenException(
        'PDF quote exports require the Starter plan or higher.',
      );
    }

    if (quote.pdfPath) {
      try {
        return await this.storage.getObjectBuffer(quote.pdfPath);
      } catch {
        // Worker PDF not yet generated or MinIO unavailable; generate on-the-fly below
      }
    }

    return this.renderPdfBuffer(quote);
  }

  private renderPdfBuffer(quote: any): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const formatMoney = (cents: number, currency: string) =>
        new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: currency || 'EUR',
        }).format(cents / 100);

      const customer = (quote.lead?.customerInfo || {}) as Record<string, any>;
      const fields = (quote.lead?.fieldsSnapshot || {}) as Record<string, any>;
      const configSnap = (quote.lead?.configSnapshot || {}) as Record<string, any>;
      const lineItems = (Array.isArray(quote.lineItems) ? quote.lineItems : []) as Array<{
        label: string;
        amount_cents: number;
      }>;

      doc.fontSize(20).text(quote.organization?.name || 'Triad 3D Configurator', {
        align: 'left',
      });
      doc.moveDown(0.3);
      doc.fontSize(12).fillColor('#475569').text(`Quote #${quote.id}`);
      doc.text(`Product: ${configSnap?.meta?.name || 'Custom Configuration'}`);
      doc.text(`Date: ${new Date(quote.createdAt).toLocaleDateString()}`);
      if (quote.expiresAt) {
        doc.text(`Valid Until: ${new Date(quote.expiresAt).toLocaleDateString()}`);
      }
      doc.moveDown();

      doc.fillColor('#0f172a').fontSize(14).text('Customer Details');
      doc.fontSize(11).fillColor('#334155');
      if (customer.name) doc.text(`Name: ${customer.name}`);
      if (customer.email) doc.text(`Email: ${customer.email}`);
      if (customer.phone) doc.text(`Phone: ${customer.phone}`);
      if (customer.company) doc.text(`Company: ${customer.company}`);
      doc.moveDown();

      doc.fillColor('#0f172a').fontSize(14).text('Selected Configuration');
      doc.fontSize(11).fillColor('#334155');
      for (const [key, val] of Object.entries(fields)) {
        doc.text(`• ${key}: ${String(val)}`);
      }
      doc.moveDown();

      doc.fillColor('#0f172a').fontSize(14).text('Authoritative Price Breakdown');
      doc.fontSize(11).fillColor('#334155');
      for (const item of lineItems) {
        doc.text(`${item.label}: ${formatMoney(item.amount_cents, quote.currency)}`);
      }
      doc.moveDown(0.5);
      doc
        .fontSize(14)
        .fillColor('#0f172a')
        .text(`Total: ${formatMoney(quote.totalPriceCents, quote.currency)}`, {
          underline: true,
        });

      doc.end();
    });
  }
}
