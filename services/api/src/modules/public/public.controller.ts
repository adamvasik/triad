import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  Req,
  Res,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { ConfigStatus, OrganizationStatus, VerificationStatus } from '@prisma/client';
import { toString as qrToSvgString } from 'qrcode';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { QuotesService } from '../quotes/quotes.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { CreatePublicQuoteDto } from '../quotes/dto/quote.dto';
import {
  resolveSigningSecret,
  verifyScopedToken,
} from '../../common/security/signed-token.util';
import { TurnstileService } from '../../common/security/turnstile.service';

const SAFE_ASSET_MIME_TYPES = new Set([
  'model/gltf-binary',
  'model/gltf+json',
  'model/vnd.usdz+zip',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/ktx2',
  'application/octet-stream',
]);

@Controller('public')
export class PublicController {
  private readonly publishedAssetCache = new Map<
    string,
    { allowed: boolean; expiresAt: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly quotesService: QuotesService,
    private readonly configService: ConfigService,
    @Optional() private readonly turnstileService?: TurnstileService,
    @Optional() private readonly analyticsService?: AnalyticsService,
  ) {}

  @Get('config')
  async getPublicConfig(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Query('configId') configId?: string,
    @Query('domain') domainParam?: string,
  ) {
    const tenant = (req as any).tenant as
      | { orgId: string; domainId: string; configId: string; hostname: string }
      | undefined;

    let resolvedConfigId = tenant?.configId || configId;
    let resolvedOrgId = tenant?.orgId;

    if (!resolvedConfigId && domainParam) {
      const domain = await this.prisma.domain.findUnique({
        where: { hostname: domainParam.trim().toLowerCase() },
      });
      if (domain && domain.verificationStatus === VerificationStatus.VERIFIED) {
        resolvedConfigId = domain.configId;
        resolvedOrgId = domain.organizationId;
      }
    }

    if (!resolvedConfigId) {
      throw new BadRequestException('No published configurator or verified domain specified.');
    }

    const config = await this.prisma.config.findFirst({
      where: {
        id: resolvedConfigId,
        status: ConfigStatus.PUBLISHED,
        ...(resolvedOrgId ? { organizationId: resolvedOrgId } : {}),
        organization: {
          status: {
            notIn: [OrganizationStatus.SUSPENDED, OrganizationStatus.ARCHIVED],
          },
        },
      },
      include: {
        organization: {
          select: { id: true, name: true },
        },
      },
    });

    if (!config) {
      throw new NotFoundException('Published configurator not found.');
    }

    res.set('Cache-Control', 'public, max-age=60');
    res.set('ETag', `"${config.id}-${config.version}-${config.updatedAt.getTime()}"`);

    return {
      id: config.id,
      name: config.name,
      version: config.version,
      organization: config.organization,
      jsonConfig: (config as any).publishedJsonConfig ?? config.jsonConfig,
    };
  }

  @Get('configs/:configId')
  async getPublicConfigById(
    @Req() req: Request,
    @Param('configId') configId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const tenant = (req as any).tenant as
      | { orgId: string; domainId: string; configId: string; hostname: string }
      | undefined;

    const config = await this.prisma.config.findFirst({
      where: {
        id: configId,
        status: ConfigStatus.PUBLISHED,
        ...(tenant?.orgId ? { organizationId: tenant.orgId } : {}),
        organization: {
          status: {
            notIn: [OrganizationStatus.SUSPENDED, OrganizationStatus.ARCHIVED],
          },
        },
      },
      include: {
        organization: {
          select: { id: true, name: true },
        },
      },
    });

    if (!config) {
      throw new NotFoundException('Published configurator not found.');
    }

    res.set('Cache-Control', 'public, max-age=60');
    res.set('ETag', `"${config.id}-${config.version}-${config.updatedAt.getTime()}"`);

    return {
      id: config.id,
      name: config.name,
      version: config.version,
      organization: config.organization,
      jsonConfig: (config as any).publishedJsonConfig ?? config.jsonConfig,
    };
  }

  private async isAssetPublishedForOrg(assetId: string, organizationId: string): Promise<boolean> {
    const cacheKey = `${organizationId}:${assetId}`;
    const now = Date.now();
    const cached = this.publishedAssetCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.allowed;
    }

    const publishedConfigs = await this.prisma.config.findMany({
      where: {
        organizationId,
        status: ConfigStatus.PUBLISHED,
      },
      select: { jsonConfig: true, publishedJsonConfig: true },
    });

    const assetPathFragment = `/assets/${assetId}/file`;
    const allowed = publishedConfigs.some((cfg) => {
      const json = ((cfg as any).publishedJsonConfig ?? cfg.jsonConfig) as any;
      if (!json || !Array.isArray(json.assets)) return false;
      return json.assets.some(
        (a: any) =>
          a &&
          (a.id === assetId ||
            (typeof a.url === 'string' && a.url.includes(assetPathFragment)) ||
            (typeof a.usdzUrl === 'string' && a.usdzUrl.includes(assetPathFragment)) ||
            (typeof a.thumbnailUrl === 'string' && a.thumbnailUrl.includes(assetPathFragment))),
      );
    });

    if (this.publishedAssetCache.size >= 5000) {
      this.publishedAssetCache.clear();
    }
    this.publishedAssetCache.set(cacheKey, {
      allowed,
      expiresAt: now + 30_000,
    });
    return allowed;
  }

  @Get('assets/:assetId/file')
  async streamAssetFile(
    @Req() req: Request,
    @Param('assetId') assetId: string,
    @Query('variant') variant: string | undefined,
    @Query('token') token: string | undefined,
    @Res() res: Response,
  ) {
    const tenant = (req as any).tenant as
      | { orgId: string; domainId: string; configId: string; hostname: string }
      | undefined;

    const asset = await this.prisma.asset.findUnique({
      where: { id: assetId },
      include: {
        organization: {
          select: { id: true, status: true },
        },
      },
    });

    if (
      !asset ||
      asset.organization.status === OrganizationStatus.SUSPENDED ||
      asset.organization.status === OrganizationStatus.ARCHIVED
    ) {
      throw new NotFoundException('Asset not found.');
    }

    if (tenant?.orgId && asset.organizationId !== tenant.orgId) {
      throw new NotFoundException('Asset not found.');
    }

    const hasValidToken = verifyScopedToken(
      token,
      'asset-file',
      asset.id,
      asset.organizationId,
      resolveSigningSecret(this.configService),
    );

    if (!hasValidToken) {
      const isPublished = await this.isAssetPublishedForOrg(asset.id, asset.organizationId);
      if (!isPublished) {
        throw new NotFoundException('Asset not found.');
      }
    }

    let key = asset.optimizedPath || asset.storagePath;
    let contentType = SAFE_ASSET_MIME_TYPES.has(asset.mimeType)
      ? asset.mimeType
      : 'application/octet-stream';

    if (variant) {
      if (variant === 'original') {
        key = asset.storagePath;
      } else if (variant === 'usdz') {
        if (!asset.usdzPath) {
          throw new NotFoundException('Requested asset variant is not available.');
        }
        key = asset.usdzPath;
        contentType = 'model/vnd.usdz+zip';
      } else if (variant === 'thumbnail') {
        if (!asset.thumbnailPath) {
          throw new NotFoundException('Requested asset variant is not available.');
        }
        key = asset.thumbnailPath;
        contentType = 'image/png';
      } else if (variant === 'optimized') {
        if (!asset.optimizedPath) {
          throw new NotFoundException('Requested asset variant is not available.');
        }
        key = asset.optimizedPath;
      } else {
        throw new BadRequestException(`Unknown asset variant "${variant}".`);
      }
    }

    const resolvedVariant =
      variant || (asset.optimizedPath ? 'optimized' : 'original');
    const etag = `"${asset.id}-${resolvedVariant}-${key.length}"`;
    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }

    const cdnBaseUrl = this.configService.get<string>('CDN_BASE_URL')?.trim();
    if (cdnBaseUrl && !hasValidToken) {
      res.set({
        'Cache-Control': 'public, max-age=3600',
        ETag: etag,
      });
      res.redirect(302, `${cdnBaseUrl.replace(/\/$/, '')}/${key}`);
      return;
    }

    const deliveryMode = this.configService
      .get<string>('ASSET_DELIVERY_MODE')
      ?.trim()
      ?.toLowerCase();
    if (deliveryMode === 'presigned') {
      const signedUrl = await this.storage.getPresignedDownloadUrl(key, 300);
      res.set({
        'Cache-Control': 'private, max-age=240',
        ETag: etag,
      });
      res.redirect(302, signedUrl);
      return;
    }

    try {
      const { stream, contentLength } = await this.storage.getObjectStream(key);
      res.set({
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cache-Control': hasValidToken ? 'private, max-age=3600' : 'public, max-age=3600',
        ETag: etag,
        ...(contentLength ? { 'Content-Length': String(contentLength) } : {}),
      });
      stream.on('error', () => {
        if (!res.headersSent) {
          res.status(404).end();
        } else {
          res.end();
        }
      });
      stream.pipe(res);
    } catch {
      throw new NotFoundException('Asset file is not available in storage.');
    }
  }

  @Post('quotes')
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  async createPublicQuote(
    @Req() req: Request,
    @Body() dto: CreatePublicQuoteDto,
  ) {
    await this.turnstileService?.verify(dto.captchaToken, req.ip);
    const tenant = (req as any).tenant;
    return this.quotesService.createPublicQuote(dto, tenant);
  }

  @Get('quotes/:quoteId/pdf')
  async downloadPublicQuotePdf(
    @Param('quoteId') quoteId: string,
    @Query('token') token: string | undefined,
    @Res() res: Response,
  ) {
    const pdfBuffer = await this.quotesService.getPublicQuotePdfBuffer(quoteId, token);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="quote-${quoteId}.pdf"`,
      'Content-Length': pdfBuffer.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });
    res.send(pdfBuffer);
  }

  @Post('events')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async trackPublicEvent(
    @Req() req: Request,
    @Body()
    body: {
      configId?: string;
      eventType?: string;
      sessionId?: string;
      payload?: Record<string, any>;
    },
  ) {
    const tenant = (req as any).tenant as { configId?: string } | undefined;
    const configId = body?.configId || tenant?.configId;
    if (!configId || !body?.eventType) {
      throw new BadRequestException('configId and eventType are required.');
    }
    if (!this.analyticsService) {
      return { recorded: false };
    }
    return this.analyticsService.trackPublicEvent({
      configId,
      eventType: body.eventType,
      sessionId: body.sessionId,
      payload: body.payload,
    });
  }

  @Get('qr')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async generateQrSvg(
    @Query('url') rawUrl: string | undefined,
    @Res() res: Response,
  ) {
    const trimmed = rawUrl?.trim();
    if (!trimmed || trimmed.length > 1024) {
      throw new BadRequestException('A valid url (max 1024 chars) is required.');
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new BadRequestException('Invalid url format.');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new BadRequestException('QR url must use http or https protocol.');
    }
    const svg = await qrToSvgString(parsed.toString(), {
      type: 'svg',
      margin: 1,
      width: 192,
    });
    res.set({
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(svg);
  }
}
