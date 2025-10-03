import { randomBytes, randomUUID } from 'crypto';

export function makeToken(length: number): string {
  return randomBytes(length).toString('hex');
}

export function generateUUID(): string {
  return randomUUID();
}
