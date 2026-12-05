import { Logger } from '@nestjs/common';
import { Pool } from 'pg';

const logger = new Logger('WorkerDbHelper');
let pool: Pool | null = null;

function getPool(): Pool | null {
  if (process.env.NODE_ENV === 'test' || !process.env.DATABASE_URL) {
    return null;
  }
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
    pool.on('error', (err) => {
      logger.warn(`Unexpected Postgres pool error: ${err.message}`);
    });
  }
  return pool;
}

export async function updateAssetProcessingResult(
  assetId: string,
  orgId: string,
  data: {
    optimizedPath?: string;
    status?: string;
    metadata?: Record<string, any>;
  },
): Promise<void> {
  const db = getPool();
  if (!db) return;

  try {
    await db.query(
      `UPDATE "Asset"
       SET "optimizedPath" = COALESCE($3, "optimizedPath"),
           "status" = COALESCE($4, "status"),
           "metadata" = COALESCE($5::jsonb, "metadata")
       WHERE id = $1 AND "organizationId" = $2`,
      [
        assetId,
        orgId,
        data.optimizedPath ?? null,
        data.status ?? null,
        data.metadata ? JSON.stringify(data.metadata) : null,
      ],
    );
  } catch (err: any) {
    logger.warn(`Failed to update Asset ${assetId} processing status: ${err.message}`);
  }
}

export async function updateAssetUsdzPath(
  assetId: string,
  orgId: string,
  usdzPath: string,
): Promise<void> {
  const db = getPool();
  if (!db) return;

  try {
    await db.query(
      `UPDATE "Asset"
       SET "usdzPath" = $3
       WHERE id = $1 AND "organizationId" = $2`,
      [assetId, orgId, usdzPath],
    );
  } catch (err: any) {
    logger.warn(`Failed to update Asset ${assetId} usdzPath: ${err.message}`);
  }
}

export async function updateAssetThumbnailPath(
  assetId: string,
  orgId: string,
  thumbnailPath: string,
): Promise<void> {
  const db = getPool();
  if (!db) return;

  try {
    await db.query(
      `UPDATE "Asset"
       SET "thumbnailPath" = $3
       WHERE id = $1 AND "organizationId" = $2`,
      [assetId, orgId, thumbnailPath],
    );
  } catch (err: any) {
    logger.warn(`Failed to update Asset ${assetId} thumbnailPath: ${err.message}`);
  }
}

export async function updateQuotePdfPath(
  quoteId: string,
  orgId: string,
  pdfPath: string,
): Promise<void> {
  const db = getPool();
  if (!db) return;

  try {
    await db.query(
      `UPDATE "Quote"
       SET "pdfPath" = $3, "updatedAt" = NOW()
       WHERE id = $1 AND "organizationId" = $2`,
      [quoteId, orgId, pdfPath],
    );
  } catch (err: any) {
    logger.warn(`Failed to update Quote ${quoteId} pdfPath: ${err.message}`);
  }
}

export async function updateQuoteThumbnailPath(
  quoteId: string,
  orgId: string,
  thumbnailPath: string,
): Promise<void> {
  const db = getPool();
  if (!db) return;

  try {
    await db.query(
      `UPDATE "Quote"
       SET "thumbnailPath" = $3, "updatedAt" = NOW()
       WHERE id = $1 AND "organizationId" = $2`,
      [quoteId, orgId, thumbnailPath],
    );
  } catch (err: any) {
    logger.warn(`Failed to update Quote ${quoteId} thumbnailPath: ${err.message}`);
  }
}

export async function closeWorkerDbPool(): Promise<void> {
  if (pool) {
    await pool.end().catch(() => undefined);
    pool = null;
  }
}
