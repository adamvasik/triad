import { createHmac, timingSafeEqual } from 'crypto';
import type { ConfigService } from '@nestjs/config';

const INSECURE_DEV_DEFAULT = 'a-super-secret-hash-secret-for-tokens';
const FALLBACK_DEV_SECRET = 'dev-local-signing-secret-do-not-use-in-prod';

export function resolveSigningSecret(configService?: ConfigService): string {
  const isProduction =
    configService?.get<string>('NODE_ENV') === 'production' ||
    process.env.NODE_ENV === 'production';

  const secret =
    configService?.get<string>('TOKEN_HASH_SECRET') ||
    configService?.get<string>('JWT_SECRET') ||
    process.env.TOKEN_HASH_SECRET ||
    process.env.JWT_SECRET;

  if (isProduction) {
    if (!secret || secret.length < 32 || secret === INSECURE_DEV_DEFAULT) {
      throw new Error(
        'TOKEN_HASH_SECRET (or JWT_SECRET) must be at least 32 non-default characters in production.',
      );
    }
    return secret;
  }

  if (secret && secret.length >= 16) {
    return secret;
  }

  return FALLBACK_DEV_SECRET;
}

export function signScopedToken(
  scope: string,
  subjectId: string,
  orgId: string,
  ttlSeconds: number,
  secret: string,
): string {
  const expiresAtMs = Date.now() + Math.max(1, ttlSeconds) * 1000;
  const payload = `${scope}:${orgId}:${subjectId}:${expiresAtMs}`;
  const hmacHex = createHmac('sha256', secret).update(payload).digest('hex');
  return `${expiresAtMs}.${hmacHex}`;
}

export function verifyScopedToken(
  token: string | undefined,
  scope: string,
  subjectId: string,
  orgId: string,
  secret: string,
): boolean {
  if (!token || typeof token !== 'string') {
    return false;
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return false;
  }

  const [expiresStr, providedHex] = parts;
  if (!/^\d+$/.test(expiresStr) || !/^[0-9a-fA-F]{64}$/.test(providedHex)) {
    return false;
  }

  const expiresAtMs = Number(expiresStr);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
    return false;
  }

  const payload = `${scope}:${orgId}:${subjectId}:${expiresAtMs}`;
  const expectedBuf = createHmac('sha256', secret).update(payload).digest();
  const providedBuf = Buffer.from(providedHex, 'hex');

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, providedBuf);
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export function signMfaChallengeToken(
  userId: string,
  secret: string,
  ttlSeconds = 300,
): string {
  const payload = {
    scope: 'mfa-challenge',
    sub: userId,
    exp: Math.floor(Date.now() / 1000) + Math.max(1, ttlSeconds),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(encodedPayload).digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifyMfaChallengeToken(token: string, secret: string): string | null {
  if (!token || typeof token !== 'string') {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) {
    return null;
  }

  const expectedSig = createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  if (!constantTimeEqual(providedSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (
      !parsed ||
      parsed.scope !== 'mfa-challenge' ||
      typeof parsed.sub !== 'string' ||
      !parsed.sub ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return parsed.sub;
  } catch {
    return null;
  }
}
