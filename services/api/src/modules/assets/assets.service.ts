import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AssetType } from '@prisma/client';
import * as path from 'path';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { JobQueue } from '../queues/job.queue';
import { generateUUID } from '@triad/utils/crypto';
import {
  resolveSigningSecret,
  signScopedToken,
} from '../../common/security/signed-token.util';
import { getPlanLimits, planHasFeature } from '../billing/plan-limits.util';
import { PaginationQueryDto, normalizePagination } from '../../common/dto/pagination.dto';
import { AuditService } from '../audit/audit.service';

const ALLOWED_EXTENSIONS = new Set([
  '.glb',
  '.gltf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.ktx2',
  '.usdz',
]);

const CANONICAL_MIME_BY_EXT: Record<string, string> = {
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ktx2': 'image/ktx2',
  '.usdz': 'model/vnd.usdz+zip',
};

const KTX2_MAGIC = Buffer.from([
  0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

@Injectable()
export class AssetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly jobQueue: JobQueue,
    @Optional() private readonly configService?: ConfigService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  private resolveAssetType(ext: string): AssetType {
    switch (ext) {
      case '.glb':
      case '.gltf':
        return AssetType.GLB;
      case '.usdz':
        return AssetType.USDZ;
      case '.ktx2':
        return AssetType.TEXTURE;
      case '.png':
      case '.jpg':
      case '.jpeg':
      case '.webp':
        return AssetType.IMAGE;
      default:
        return AssetType.OTHER;
    }
  }

  private validateMagicBytes(ext: string, buffer: Buffer): void {
    switch (ext) {
      case '.glb':
        if (buffer.length < 12 || buffer.toString('ascii', 0, 4) !== 'glTF') {
          throw new BadRequestException('Invalid GLB file header.');
        }
        return;
      case '.gltf': {
        try {
          const parsed = JSON.parse(buffer.toString('utf8'));
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !parsed.asset) {
            throw new Error('Missing glTF asset root');
          }
        } catch {
          throw new BadRequestException('Invalid glTF JSON file.');
        }
        return;
      }
      case '.png':
        if (buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_MAGIC)) {
          throw new BadRequestException('Invalid PNG file signature.');
        }
        return;
      case '.jpg':
      case '.jpeg':
        if (
          buffer.length < 3 ||
          buffer[0] !== 0xff ||
          buffer[1] !== 0xd8 ||
          buffer[2] !== 0xff
        ) {
          throw new BadRequestException('Invalid JPEG file signature.');
        }
        return;
      case '.webp':
        if (
          buffer.length < 12 ||
          buffer.toString('ascii', 0, 4) !== 'RIFF' ||
          buffer.toString('ascii', 8, 12) !== 'WEBP'
        ) {
          throw new BadRequestException('Invalid WebP file signature.');
        }
        return;
      case '.ktx2':
        if (buffer.length < 12 || !buffer.subarray(0, 12).equals(KTX2_MAGIC)) {
          throw new BadRequestException('Invalid KTX2 file signature.');
        }
        return;
      case '.usdz':
        if (
          buffer.length < 4 ||
          buffer[0] !== 0x50 ||
          buffer[1] !== 0x4b ||
          buffer[2] !== 0x03 ||
          buffer[3] !== 0x04
        ) {
          throw new BadRequestException('Invalid USDZ archive header.');
        }
        return;
      default:
        throw new BadRequestException(`Unsupported asset extension "${ext}".`);
    }
  }

  private buildPreviewUrl(assetId: string, orgId: string): string {
    const token = signScopedToken(
      'asset-file',
      assetId,
      orgId,
      7200,
      resolveSigningSecret(this.configService),
    );
    return `/api/public/assets/${assetId}/file?token=${encodeURIComponent(token)}`;
  }

  private async assertStorageQuota(orgId: string, incomingBytes: number): Promise<void> {
    if (
      typeof this.prisma.organization?.findUnique !== 'function' ||
      typeof this.prisma.asset?.aggregate !== 'function'
    ) {
      return;
    }
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { plan: true },
    });
    if (!org) return;

    const limits = getPlanLimits(org.plan);
    const agg = await this.prisma.asset.aggregate({
      where: { organizationId: orgId },
      _sum: { sizeBytes: true },
    });
    const usedBytes = Number(agg?._sum?.sizeBytes || 0);
    const limitBytes = limits.assetsMb * 1024 * 1024;
    if (usedBytes + incomingBytes > limitBytes) {
      throw new ForbiddenException(
        `Storage quota (${limits.assetsMb} MB) exceeded for your ${org.plan} plan.`,
      );
    }
  }

  private async shouldEnqueueUsdz(orgId: string): Promise<boolean> {
    if (typeof this.prisma.organization?.findUnique !== 'function') {
      return true;
    }
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { plan: true },
    });
    if (!org?.plan) return true;
    return planHasFeature(org.plan, 'ar_usdz');
  }

  async uploadAsset(
    orgId: string,
    file: { originalname: string; mimetype: string; buffer: Buffer; size: number },
  ) {
    if (!file || !file.buffer) {
      throw new BadRequestException('File is required.');
    }

    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new BadRequestException(
        `Unsupported asset file extension "${ext}". Allowed: ${Array.from(ALLOWED_EXTENSIONS).join(', ')}`,
      );
    }

    this.validateMagicBytes(ext, file.buffer);
    const fileSize = file.size || file.buffer.length;
    await this.assertStorageQuota(orgId, fileSize);
    const canonicalMime = CANONICAL_MIME_BY_EXT[ext] || 'application/octet-stream';

    const assetId = generateUUID();
    const safeFileName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `assets/${orgId}/${assetId}/${safeFileName}`;

    await this.storage.uploadBuffer(storagePath, file.buffer, canonicalMime);

    let asset;
    try {
      asset = await this.prisma.asset.create({
        data: {
          id: assetId,
          fileName: safeFileName,
          storagePath,
          assetType: this.resolveAssetType(ext),
          mimeType: canonicalMime,
          sizeBytes: file.size || file.buffer.length,
          status: 'UPLOADED',
          organizationId: orgId,
        },
      });
    } catch (err) {
      await this.storage.deleteObject(storagePath).catch(() => undefined);
      throw err;
    }

    if (ext === '.glb' || ext === '.gltf') {
      await this.jobQueue.enqueueAssetProcessing(asset.id, orgId, storagePath);
      if (await this.shouldEnqueueUsdz(orgId)) {
        await this.jobQueue.enqueueUsdzConversion({
          assetId: asset.id,
          orgId,
          storagePath,
        });
      }
      await this.jobQueue.enqueueThumbnailGeneration({
        assetId: asset.id,
        orgId,
        storagePath,
        title: safeFileName,
      });
    }

    return {
      ...asset,
      url: `/api/public/assets/${asset.id}/file`,
      previewUrl: this.buildPreviewUrl(asset.id, orgId),
    };
  }

  async listAssets(orgId: string, query?: PaginationQueryDto) {
    const { take, skip } = normalizePagination(query);
    const assets = await this.prisma.asset.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
      take,
      skip,
    });
    return assets.map((asset) => ({
      ...asset,
      url: `/api/public/assets/${asset.id}/file`,
      previewUrl: this.buildPreviewUrl(asset.id, orgId),
    }));
  }

  async countAssets(orgId: string): Promise<number> {
    return typeof this.prisma.asset?.count === 'function'
      ? this.prisma.asset.count({ where: { organizationId: orgId } })
      : 0;
  }

  async createPresignedUpload(
    orgId: string,
    fileName: string,
    sizeBytes: number,
  ) {
    const safeFileName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const ext = path.extname(safeFileName).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new BadRequestException(
        `Unsupported asset file extension "${ext}". Allowed: ${Array.from(ALLOWED_EXTENSIONS).join(', ')}`,
      );
    }

    await this.assertStorageQuota(orgId, sizeBytes);

    const assetId = generateUUID();
    const storagePath = `assets/${orgId}/${assetId}/${safeFileName}`;
    const contentType = CANONICAL_MIME_BY_EXT[ext] || 'application/octet-stream';
    const expiresInSeconds = 900;
    const uploadUrl = await this.storage.getPresignedUploadUrl(
      storagePath,
      contentType,
      expiresInSeconds,
    );

    return {
      assetId,
      fileName: safeFileName,
      storagePath,
      contentType,
      uploadUrl,
      expiresInSeconds,
    };
  }

  async confirmPresignedUpload(
    orgId: string,
    assetId: string,
    fileName: string,
  ) {
    const safeAssetId = assetId.trim();
    if (!/^[a-zA-Z0-9_-]{8,128}$/.test(safeAssetId)) {
      throw new BadRequestException('Invalid assetId format.');
    }

    const safeFileName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const ext = path.extname(safeFileName).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new BadRequestException(`Unsupported asset file extension "${ext}".`);
    }

    const storagePath = `assets/${orgId}/${safeAssetId}/${safeFileName}`;
    const head = await this.storage.headObject(storagePath);
    if (!head) {
      throw new NotFoundException('Uploaded object not found in storage.');
    }

    const sizeBytes = Number(head.contentLength || 0);
    if (sizeBytes <= 0 || sizeBytes > 50 * 1024 * 1024) {
      await this.storage.deleteObject(storagePath).catch(() => undefined);
      throw new BadRequestException('Uploaded object size is invalid or exceeds 50 MB.');
    }

    const buffer = await this.storage.getObjectBuffer(storagePath);
    try {
      this.validateMagicBytes(ext, buffer);
    } catch (err) {
      await this.storage.deleteObject(storagePath).catch(() => undefined);
      throw err;
    }

    await this.assertStorageQuota(orgId, sizeBytes);
    const canonicalMime = CANONICAL_MIME_BY_EXT[ext] || 'application/octet-stream';

    let asset;
    try {
      asset = await this.prisma.asset.create({
        data: {
          id: safeAssetId,
          fileName: safeFileName,
          storagePath,
          assetType: this.resolveAssetType(ext),
          mimeType: canonicalMime,
          sizeBytes,
          status: 'UPLOADED',
          organizationId: orgId,
        },
      });
    } catch (err) {
      await this.storage.deleteObject(storagePath).catch(() => undefined);
      throw err;
    }

    if (ext === '.glb' || ext === '.gltf') {
      await this.jobQueue.enqueueAssetProcessing(asset.id, orgId, storagePath);
      if (await this.shouldEnqueueUsdz(orgId)) {
        await this.jobQueue.enqueueUsdzConversion({
          assetId: asset.id,
          orgId,
          storagePath,
        });
      }
      await this.jobQueue.enqueueThumbnailGeneration({
        assetId: asset.id,
        orgId,
        storagePath,
        title: safeFileName,
      });
    }

    return {
      ...asset,
      url: `/api/public/assets/${asset.id}/file`,
      previewUrl: this.buildPreviewUrl(asset.id, orgId),
    };
  }

  async getAsset(orgId: string, assetId: string) {
    const asset = await this.prisma.asset.findFirst({
      where: { id: assetId, organizationId: orgId },
    });
    if (!asset) {
      throw new NotFoundException('Asset not found.');
    }
    return {
      ...asset,
      url: `/api/public/assets/${asset.id}/file`,
      previewUrl: this.buildPreviewUrl(asset.id, orgId),
    };
  }

  async deleteAsset(
    orgId: string,
    assetId: string,
    options?: { force?: boolean; actorUserId?: string },
  ) {
    const asset = await this.prisma.asset.findFirst({
      where: { id: assetId, organizationId: orgId },
    });
    if (!asset) {
      throw new NotFoundException('Asset not found.');
    }

    if (!options?.force && typeof this.prisma.config?.findMany === 'function') {
      const orgConfigs = await this.prisma.config.findMany({
        where: { organizationId: orgId },
        select: { id: true, name: true, jsonConfig: true, publishedJsonConfig: true },
      });
      const fragment = `/assets/${assetId}/file`;
      const referencing = orgConfigs.filter((cfg: any) => {
        for (const payload of [cfg.jsonConfig, cfg.publishedJsonConfig]) {
          if (payload && Array.isArray(payload.assets)) {
            const hit = payload.assets.some(
              (a: any) =>
                a &&
                (a.id === assetId ||
                  (typeof a.url === 'string' && a.url.includes(fragment)) ||
                  (typeof a.usdzUrl === 'string' && a.usdzUrl.includes(fragment)) ||
                  (typeof a.thumbnailUrl === 'string' && a.thumbnailUrl.includes(fragment))),
            );
            if (hit) return true;
          }
        }
        return false;
      });
      if (referencing.length > 0) {
        const names = referencing.map((c: any) => c.name).join(', ');
        throw new BadRequestException(
          `Asset is referenced by configurator(s): ${names}. Unlink it before deleting.`,
        );
      }
    }

    await this.storage.deleteObject(asset.storagePath);
    if (asset.optimizedPath) await this.storage.deleteObject(asset.optimizedPath);
    if (asset.usdzPath) await this.storage.deleteObject(asset.usdzPath);
    if (asset.thumbnailPath) await this.storage.deleteObject(asset.thumbnailPath);

    await this.prisma.asset.delete({ where: { id: assetId } });
    await this.auditService?.record({
      organizationId: orgId,
      actorUserId: options?.actorUserId,
      action: 'asset.deleted',
      targetType: 'Asset',
      targetId: assetId,
      metadata: { fileName: asset.fileName },
    });
    return { deleted: true, id: assetId };
  }
}
