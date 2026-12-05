import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import * as sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  assertSafePathSegment,
  assertSafeS3Key,
  createWorkerS3Client,
  getObjectBuffer,
  uploadBuffer,
} from '../storage/s3.helper';
import {
  updateAssetThumbnailPath,
  updateQuoteThumbnailPath,
} from '../storage/db.helper';
import { captureWorkerException } from '../observability';

@Processor('thumbnail-generation', {
  concurrency: parseInt(process.env.WORKER_CONCURRENCY || '2', 10),
  lockDuration: 60_000,
})
export class ThumbnailGenerationJob extends WorkerHost {
  private readonly logger = new Logger(ThumbnailGenerationJob.name);
  private readonly s3Client = createWorkerS3Client();

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error) {
    this.logger.error(
      `[thumbnail-generation] job ${job?.id} failed on attempt ${job?.attemptsMade}: ${error?.message}`,
    );
    captureWorkerException(error, {
      queue: 'thumbnail-generation',
      jobId: job?.id,
      attemptsMade: job?.attemptsMade,
    });
  }

  private async buildWireframeSvgElements(
    glbBuffer: Buffer,
    accent: string,
  ): Promise<string> {
    try {
      const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
      const doc = await io.readBinary(new Uint8Array(glbBuffer));
      const points: Array<[number, number, number]> = [];
      const edges: Array<[number, number]> = [];

      for (const mesh of doc.getRoot().listMeshes()) {
        for (const prim of mesh.listPrimitives()) {
          const posAcc = prim.getAttribute('POSITION');
          if (!posAcc) continue;
          const count = posAcc.getCount();
          const baseOffset = points.length;
          const stride = Math.max(1, Math.floor(count / 240));
          for (let i = 0; i < count; i += stride) {
            const v = posAcc.getElement(i, [0, 0, 0]);
            points.push([v[0], v[1], v[2]]);
          }
          const idxAcc = prim.getIndices();
          if (idxAcc && stride === 1) {
            const idxCount = Math.min(idxAcc.getCount(), 900);
            for (let i = 0; i + 2 < idxCount; i += 3) {
              const a = baseOffset + idxAcc.getScalar(i);
              const b = baseOffset + idxAcc.getScalar(i + 1);
              const c = baseOffset + idxAcc.getScalar(i + 2);
              edges.push([a, b], [b, c], [c, a]);
            }
          }
        }
      }

      if (points.length === 0) return '';

      // Isometric projection
      const projected = points.map(([x, y, z]) => {
        const px = (x - z) * 0.866;
        const py = -y + (x + z) * 0.4;
        return [px, py] as [number, number];
      });

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const [px, py] of projected) {
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }

      const span = Math.max(maxX - minX, maxY - minY, 0.001);
      const scale = 170 / span;
      const cx = 365;
      const cy = 285;
      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;

      const mapPt = ([px, py]: [number, number]): [number, number] => [
        cx + (px - midX) * scale,
        cy + (py - midY) * scale,
      ];

      if (edges.length > 0) {
        const lines = edges
          .slice(0, 350)
          .filter(([a, b]) => projected[a] && projected[b])
          .map(([a, b]) => {
            const [x1, y1] = mapPt(projected[a]);
            const [x2, y2] = mapPt(projected[b]);
            return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${accent}" stroke-opacity="0.55" stroke-width="1"/>`;
          })
          .join('');
        return `<g>${lines}</g>`;
      }

      const dots = projected
        .slice(0, 240)
        .map((pt) => {
          const [x, y] = mapPt(pt);
          return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.8" fill="${accent}" fill-opacity="0.75"/>`;
        })
        .join('');
      return `<g>${dots}</g>`;
    } catch {
      return '';
    }
  }

  async process(
    job: Job<{
      assetId: string;
      orgId?: string;
      configId?: string;
      quoteId?: string;
      storagePath?: string;
      fields?: Record<string, any>;
      title?: string;
    }>,
  ): Promise<{ thumbnailKey: string }> {
    const safeAssetId = assertSafePathSegment(job.data.assetId, 'assetId');
    const safeOrgId = assertSafePathSegment(job.data.orgId, 'orgId');
    const safeQuoteId = job.data.quoteId
      ? assertSafePathSegment(job.data.quoteId, 'quoteId')
      : undefined;
    const { fields = {}, title = '3D Configurator', storagePath } = job.data;
    const assetPrefix = `assets/${safeOrgId}/${safeAssetId}/`;
    const orgAssetsPrefix = `assets/${safeOrgId}/`;
    const thumbnailKey = safeQuoteId
      ? `quotes/${safeOrgId}/${safeQuoteId}/thumbnail.png`
      : `${assetPrefix}thumbnail.png`;

    try {
      this.logger.log(
        safeQuoteId
          ? `Generating thumbnail for quote ${safeQuoteId}`
          : `Generating thumbnail for asset ${safeAssetId}`,
      );

      const accent =
        typeof fields.frameColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(fields.frameColor)
          ? fields.frameColor
          : '#2563eb';

      let wireframeSvg = '';
      try {
        const candidateKey = safeQuoteId
          ? storagePath
            ? assertSafeS3Key(storagePath, orgAssetsPrefix)
            : null
          : assertSafeS3Key(storagePath || `${assetPrefix}original.glb`, assetPrefix);
        if (candidateKey) {
          const glbBuffer = await getObjectBuffer(this.s3Client, candidateKey);
          if (glbBuffer && glbBuffer.length > 12) {
            wireframeSvg = await this.buildWireframeSvgElements(glbBuffer, accent);
          }
        }
      } catch {
        // Optional GLB inspection fallback when model isn't fetched or in mocked runs
      }

      const summaryLines = Object.entries(fields)
        .slice(0, 4)
        .map(
          ([k, v], i) =>
            `<text x="48" y="${260 + i * 38}" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" fill="#e2e8f0">${this.escapeXml(
              `${k}: ${String(v)}`,
            )}</text>`,
        )
        .join('');

      const svg = `
        <svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#0f172a"/>
              <stop offset="100%" stop-color="#1e293b"/>
            </linearGradient>
          </defs>
          <rect width="512" height="512" rx="24" fill="url(#bg)"/>
          <rect x="36" y="36" width="440" height="12" rx="6" fill="${accent}"/>
          <text x="48" y="110" font-family="DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="bold" fill="#ffffff">${this.escapeXml(
            String(title).slice(0, 28),
          )}</text>
          <text x="48" y="152" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" fill="#94a3b8">Asset: ${this.escapeXml(
            safeAssetId.slice(0, 24),
          )}</text>
          <rect x="48" y="180" width="416" height="2" fill="#334155"/>
          ${wireframeSvg}
          ${summaryLines || '<text x="48" y="260" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" fill="#cbd5e1">3D Asset Ready</text>'}
          <text x="48" y="465" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" fill="#64748b">Triad 3D Configurator Platform</text>
        </svg>
      `;

      const sharpFn: any = (sharp as any).default || sharp;
      const pngBuffer = await sharpFn(Buffer.from(svg)).png().toBuffer();

      await uploadBuffer(this.s3Client, thumbnailKey, pngBuffer, 'image/png');
      if (safeQuoteId) {
        await updateQuoteThumbnailPath(safeQuoteId, safeOrgId, thumbnailKey);
      } else {
        await updateAssetThumbnailPath(safeAssetId, safeOrgId, thumbnailKey);
      }
      this.logger.log(`Thumbnail uploaded to ${thumbnailKey}`);
      return { thumbnailKey };
    } catch (error) {
      this.logger.error(`Thumbnail generation failed for ${safeAssetId}: ${String(error)}`);
      throw error;
    }
  }

  private escapeXml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }
}
