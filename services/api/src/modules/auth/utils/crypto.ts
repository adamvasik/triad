import * as crypto from 'crypto';

/**
 * Generates a secure, URL-safe random token.
 * @param lengthBytes The number of bytes to generate. Defaults to 64.
 * @returns A hex-encoded random token.
 */
export function makeToken(lengthBytes = 64): string {
  return crypto.randomBytes(lengthBytes).toString('hex');
}

/**
 * Hashes a token using HMAC-SHA256.
 * @param token The token to hash.
 * @returns The HMAC-SHA256 hash of the token, in hex format.
 * @throws An error if the TOKEN_HASH_SECRET environment variable is not set.
 */
export function hashToken(token: string): string {
  const secret = process.env.TOKEN_HASH_SECRET;
  if (!secret) {
    throw new Error('TOKEN_HASH_SECRET environment variable not set');
  }
  return crypto.createHmac('sha256', secret).update(token).digest('hex');
}