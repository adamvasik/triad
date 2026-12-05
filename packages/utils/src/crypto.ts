import { randomBytes, randomUUID } from 'crypto';

export function makeToken(length: number): string {
  if (!Number.isInteger(length) || length < 1 || length > 1024) {
    throw new RangeError('Token byte length must be an integer between 1 and 1024.');
  }
  return randomBytes(length).toString('hex');
}

export function generateUUID(): string {
  return randomUUID();
}
