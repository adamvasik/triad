import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Readable } from 'stream';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly isProduction: boolean;
  private bucketVerified = false;

  constructor(private readonly configService: ConfigService) {
    this.isProduction =
      this.configService.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production';

    const rawEndpoint =
      this.configService.get<string>('S3_ENDPOINT') ||
      this.configService.get<string>('MINIO_ENDPOINT') ||
      (this.isProduction ? '' : 'localhost');
    const port =
      this.configService.get<string>('MINIO_PORT') ||
      this.configService.get<string>('S3_PORT') ||
      '9000';
    const useSsl =
      this.configService.get<string>('MINIO_USE_SSL', 'false') === 'true' ||
      this.configService.get<string>('S3_USE_SSL', 'false') === 'true';

    let endpoint: string | undefined;
    if (rawEndpoint) {
      endpoint = rawEndpoint.startsWith('http')
        ? rawEndpoint
        : `${useSsl ? 'https' : 'http'}://${rawEndpoint}:${port}`;
    }

    this.bucket =
      this.configService.get<string>('S3_BUCKET') ||
      this.configService.get<string>('MINIO_BUCKET') ||
      'triad-dev';

    const accessKeyId =
      this.configService.get<string>('AWS_ACCESS_KEY_ID') ||
      this.configService.get<string>('MINIO_ACCESS_KEY') ||
      (this.isProduction ? undefined : 'minio');
    const secretAccessKey =
      this.configService.get<string>('AWS_SECRET_ACCESS_KEY') ||
      this.configService.get<string>('MINIO_SECRET_KEY') ||
      (this.isProduction ? undefined : 'minio123');

    const forcePathStyleEnv = this.configService.get<string>('S3_FORCE_PATH_STYLE');
    const forcePathStyle =
      forcePathStyleEnv === 'true' ||
      (!this.isProduction && Boolean(endpoint) && forcePathStyleEnv !== 'false');

    this.client = new S3Client({
      region: this.configService.get<string>('AWS_REGION', 'us-east-1'),
      ...(endpoint ? { endpoint } : {}),
      forcePathStyle,
      ...(accessKeyId && secretAccessKey
        ? { credentials: { accessKeyId, secretAccessKey } }
        : {}),
    });
  }

  private async ensureBucket(): Promise<void> {
    if (this.bucketVerified) return;
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      this.bucketVerified = true;
    } catch {
      if (this.isProduction) {
        this.logger.warn(`Unable to verify S3 bucket "${this.bucket}" in production`);
        return;
      }
      try {
        await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
        this.bucketVerified = true;
        this.logger.log(`Created S3/MinIO bucket "${this.bucket}"`);
      } catch (err) {
        this.logger.warn(`Unable to verify/create bucket "${this.bucket}": ${String(err)}`);
      }
    }
  }

  async checkHealth(): Promise<boolean> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      return true;
    } catch {
      return false;
    }
  }

  async headObject(
    key: string,
  ): Promise<{ contentLength?: number; contentType?: string } | null> {
    try {
      const res = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
      return {
        contentLength: res.ContentLength,
        contentType: res.ContentType,
      };
    } catch {
      return null;
    }
  }

  async getPresignedUploadUrl(
    key: string,
    contentType: string,
    expiresInSeconds = 900,
  ): Promise<string> {
    await this.ensureBucket();
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });
    return getSignedUrl(this.client as any, command as any, {
      expiresIn: expiresInSeconds,
    });
  }

  async getPresignedDownloadUrl(
    key: string,
    expiresInSeconds = 300,
  ): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });
    return getSignedUrl(this.client as any, command as any, {
      expiresIn: expiresInSeconds,
    });
  }

  async uploadBuffer(
    key: string,
    body: Buffer,
    contentType = 'application/octet-stream',
  ): Promise<string> {
    await this.ensureBucket();
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
    return key;
  }

  async getObjectBuffer(key: string): Promise<Buffer> {
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
    if (!response.Body) {
      throw new Error(`Empty object body for key: ${key}`);
    }
    const stream = response.Body as Readable;
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async getObjectStream(
    key: string,
  ): Promise<{ stream: Readable; contentType?: string; contentLength?: number }> {
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
    return {
      stream: response.Body as Readable,
      contentType: response.ContentType,
      contentLength: response.ContentLength,
    };
  }

  async deleteObject(key: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
    } catch (err) {
      this.logger.warn(`Failed to delete object "${key}": ${String(err)}`);
    }
  }
}
