import type { ConfigService } from '@nestjs/config';
import * as fs from 'fs';

function normalizePem(raw: string): string {
  return raw.replace(/\\n/g, '\n');
}

export function loadJwtPrivateKey(configService: ConfigService): string {
  const inlinePem = configService.get<string>('JWT_PRIVATE_KEY');
  if (inlinePem && inlinePem.trim()) {
    return normalizePem(inlinePem);
  }

  const keyPath = configService.get<string>('JWT_PRIVATE_KEY_PATH');
  if (!keyPath) {
    throw new Error('JWT_PRIVATE_KEY or JWT_PRIVATE_KEY_PATH must be configured.');
  }

  return fs.readFileSync(keyPath, 'utf8');
}

export function loadJwtPublicKey(configService: ConfigService): string {
  const inlinePem = configService.get<string>('JWT_PUBLIC_KEY');
  if (inlinePem && inlinePem.trim()) {
    return normalizePem(inlinePem);
  }

  const keyPath = configService.get<string>('JWT_PUBLIC_KEY_PATH');
  if (!keyPath) {
    throw new Error('JWT_PUBLIC_KEY or JWT_PUBLIC_KEY_PATH must be configured.');
  }

  return fs.readFileSync(keyPath, 'utf8');
}
