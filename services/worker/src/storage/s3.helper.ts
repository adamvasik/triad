import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3';
import { Readable } from 'stream';

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function assertSafePathSegment(value: unknown, label: string): string {
  if (typeof value !== 'string' || !SAFE_SEGMENT_RE.test(value)) {
    throw new Error(`Invalid ${label} path segment.`);
  }
  return value;
}

export function assertSafeS3Key(key: unknown, requiredPrefix?: string): string {
  if (typeof key !== 'string' || key.length === 0) {
    throw new Error('Invalid S3 object key: must be a non-empty string.');
  }
  if (/[\x00-\x1f\x7f]/.test(key) || key.includes('\\') || key.startsWith('/')) {
    throw new Error('Invalid S3 object key: contains disallowed characters.');
  }
  const segments = key.split('/');
  if (segments.some((s) => s === '' || s === '.' || s === '..')) {
    throw new Error('Invalid S3 object key: path traversal or empty segment is not allowed.');
  }
  if (requiredPrefix && !key.startsWith(requiredPrefix)) {
    throw new Error('Invalid S3 object key: key violates tenant prefix boundary.');
  }
  return key;
}

export function createWorkerS3Client(): S3Client {
  const isProd = process.env.NODE_ENV === 'production';
  const configuredEndpoint = process.env.S3_ENDPOINT || process.env.MINIO_ENDPOINT;
  const accessKeyId = process.env.MINIO_ACCESS_KEY || process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.MINIO_SECRET_KEY || process.env.AWS_SECRET_ACCESS_KEY;

  const clientConfig: ConstructorParameters<typeof S3Client>[0] = {
    region: process.env.AWS_REGION || 'us-east-1',
  };

  if (configuredEndpoint || !isProd) {
    const endpoint = configuredEndpoint || 'localhost';
    const port = process.env.MINIO_PORT || '9000';
    const useSsl = process.env.MINIO_USE_SSL === 'true';
    const protocol = useSsl ? 'https' : 'http';
    const fullEndpoint = endpoint.startsWith('http')
      ? endpoint
      : `${protocol}://${endpoint}:${port}`;
    clientConfig.endpoint = fullEndpoint;
    clientConfig.forcePathStyle = true;
  }

  if (accessKeyId && secretAccessKey) {
    clientConfig.credentials = {
      accessKeyId,
      secretAccessKey,
    };
  } else if (!isProd) {
    clientConfig.credentials = {
      accessKeyId: 'minio',
      secretAccessKey: 'minio123',
    };
  }
  // In production without static keys, S3Client falls back to IAM Role / IRSA / default credential chain.

  return new S3Client(clientConfig);
}

export function getWorkerBucket(): string {
  const bucket = process.env.MINIO_BUCKET || process.env.S3_BUCKET;
  if (bucket) return bucket;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('S3_BUCKET or MINIO_BUCKET must be configured in production.');
  }
  return 'triad-dev';
}

export async function getObjectBuffer(
  client: S3Client,
  key: string,
  bucket = getWorkerBucket(),
): Promise<Buffer> {
  const safeKey = assertSafeS3Key(key);
  const res = await client.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: safeKey,
    }),
  );
  if (!res.Body) {
    throw new Error(`S3 object ${safeKey} returned an empty body.`);
  }
  const stream = res.Body as Readable;
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export async function uploadBuffer(
  client: S3Client,
  key: string,
  body: Buffer,
  contentType = 'application/octet-stream',
  bucket = getWorkerBucket(),
): Promise<string> {
  const safeKey = assertSafeS3Key(key);

  if (process.env.NODE_ENV !== 'production') {
    try {
      await client.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch {
      await client.send(new CreateBucketCommand({ Bucket: bucket }));
    }
  }

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: safeKey,
      Body: body,
      ContentType: contentType,
    }),
  );
  return safeKey;
}
