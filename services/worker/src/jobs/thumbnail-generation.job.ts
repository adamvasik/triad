// services/worker/src/jobs/thumbnail-generation.job.ts
import { Processor, Process } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { Logger } from '@nestjs/common';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';

@Processor('thumbnail-generation')
export class ThumbnailGenerationJob {
  private readonly logger = new Logger(ThumbnailGenerationJob.name);
  private readonly s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  });

  @Process('generate-thumbnail')
  async generateThumbnail(job: Job<{ assetId: string; configId: string; fields: any }>) {
    const { assetId, configId, fields } = job.data;
    this.logger.log(`Generating thumbnail for asset ${assetId}, config ${configId}`);

    // Setup headless Three.js scene
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
    camera.position.set(0, 2, 5);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(256, 256);

    // Load glTF
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(`s3://${process.env.S3_BUCKET}/assets/${assetId}/optimized.glb`);
    scene.add(gltf.scene);

    // Apply fields (simplified example)
    // TODO: Implement binding engine to apply config fields
    renderer.render(scene, camera);

    // Convert to PNG
    const canvas = renderer.domElement;
    const dataUrl = canvas.toDataURL('image/png');
    const buffer = Buffer.from(dataUrl.split(',')[1], 'base64');

    // Upload to S3
    const putCommand = new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: `assets/${assetId}/thumbnail.png`,
      Body: buffer,
    });
    await this.s3Client.send(putCommand);

    this.logger.log(`Thumbnail generated for asset ${assetId}`);
  }
}