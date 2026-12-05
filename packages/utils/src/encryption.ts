import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'crypto';

const VERSION_PREFIX = 'v1';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32;
const HKDF_SALT = 'triad-aes-256-gcm-v1';
const HKDF_INFO = 'encryption-key';
const keyCache = new Map<string, Buffer>();

function resolveKeyMaterial(secret?: string): string {
  const raw = secret ?? process.env.ENCRYPTION_KEY ?? process.env.MFA_ENCRYPTION_KEY;
  if (!raw || typeof raw !== 'string') {
    throw new Error(
      'Encryption key is missing. Set ENCRYPTION_KEY (or pass secret explicitly).',
    );
  }
  const minLen = process.env.NODE_ENV === 'production' ? 32 : 16;
  if (raw.length < minLen) {
    throw new Error(`Encryption key must be at least ${minLen} characters.`);
  }
  return raw;
}

function deriveKey(secret?: string): Buffer {
  const raw = resolveKeyMaterial(secret);
  const cached = keyCache.get(raw);
  if (cached) {
    return cached;
  }

  let key: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    key = Buffer.from(raw, 'hex');
  } else {
    const base64Buf = Buffer.from(raw, 'base64');
    if (
      base64Buf.length === KEY_LENGTH &&
      base64Buf.toString('base64').replace(/=+$/, '') === raw.replace(/=+$/, '')
    ) {
      key = base64Buf;
    } else {
      key = Buffer.from(hkdfSync('sha256', raw, HKDF_SALT, HKDF_INFO, KEY_LENGTH));
    }
  }

  if (keyCache.size > 32) {
    keyCache.clear();
  }
  keyCache.set(raw, key);
  return key;
}

/**
 * Encrypts plaintext using AES-256-GCM with a fresh 12-byte IV per call.
 * Output format: `v1:<ivHex>:<authTagHex>:<ciphertextHex>`
 */
export async function encrypt(plaintext: string, secret?: string): Promise<string> {
  const key = deriveKey(secret);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${VERSION_PREFIX}:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts and authenticates ciphertext produced by `encrypt()`.
 */
export async function decrypt(payload: string, secret?: string): Promise<string> {
  if (!payload || typeof payload !== 'string') {
    throw new Error('Decryption failed: invalid or tampered ciphertext.');
  }

  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) {
    throw new Error('Decryption failed: invalid or tampered ciphertext.');
  }

  const [, ivHex, authTagHex, ciphertextHex] = parts;
  const isEvenHex = (s: string) => s.length % 2 === 0 && /^[0-9a-fA-F]*$/.test(s);
  if (!ivHex || !authTagHex || !isEvenHex(ivHex) || !isEvenHex(authTagHex) || !isEvenHex(ciphertextHex)) {
    throw new Error('Decryption failed: invalid or tampered ciphertext.');
  }

  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const encrypted = Buffer.from(ciphertextHex, 'hex');

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
    throw new Error('Decryption failed: invalid or tampered ciphertext.');
  }

  try {
    const key = deriveKey(secret);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    throw new Error('Decryption failed: invalid or tampered ciphertext.');
  }
}
