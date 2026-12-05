import { BadRequestException } from '@nestjs/common';
import { encrypt, decrypt } from '@triad/utils/encryption';
import { makeToken } from '@triad/utils/crypto';
import {
  resolveSigningSecret,
  signScopedToken,
  verifyScopedToken,
} from '../signed-token.util';
import { assertSafeWebhookUrl, isPrivateOrSpecialIp } from '../ssrf.util';

describe('Security Utilities', () => {
  describe('@triad/utils encryption (AES-256-GCM)', () => {
    const testKey = 'super-strong-test-encryption-key-32chars!';

    it('produces unique IVs and authenticates round-trip ciphertext', async () => {
      const c1 = await encrypt('JBSWY3DPEHPK3PXP', testKey);
      const c2 = await encrypt('JBSWY3DPEHPK3PXP', testKey);

      expect(c1).toMatch(/^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]+$/);
      expect(c1).not.toEqual(c2);

      const p1 = await decrypt(c1, testKey);
      const p2 = await decrypt(c2, testKey);
      expect(p1).toBe('JBSWY3DPEHPK3PXP');
      expect(p2).toBe('JBSWY3DPEHPK3PXP');
    });

    it('rejects tampered ciphertext or auth tag', async () => {
      const encrypted = await encrypt('top-secret-totp', testKey);
      const parts = encrypted.split(':');
      // Flip last hex char of ciphertext
      const last = parts[3].slice(-1) === 'a' ? 'b' : 'a';
      parts[3] = parts[3].slice(0, -1) + last;

      await expect(decrypt(parts.join(':'), testKey)).rejects.toThrow(
        'Decryption failed',
      );
    });

    it('rejects missing or weak encryption keys', async () => {
      const prevEnvKey = process.env.ENCRYPTION_KEY;
      const prevMfaKey = process.env.MFA_ENCRYPTION_KEY;
      delete process.env.ENCRYPTION_KEY;
      delete process.env.MFA_ENCRYPTION_KEY;

      try {
        await expect(encrypt('abc')).rejects.toThrow('Encryption key is missing');
        await expect(encrypt('abc', 'short')).rejects.toThrow('at least');
      } finally {
        if (prevEnvKey !== undefined) process.env.ENCRYPTION_KEY = prevEnvKey;
        if (prevMfaKey !== undefined) process.env.MFA_ENCRYPTION_KEY = prevMfaKey;
      }
    });

    it('validates makeToken length bounds', () => {
      expect(makeToken(16)).toMatch(/^[0-9a-f]{32}$/);
      expect(() => makeToken(0)).toThrow(RangeError);
      expect(() => makeToken(-1)).toThrow(RangeError);
    });
  });

  describe('Scoped HMAC tokens', () => {
    const secret = 'test-signing-secret-long-enough-12345';

    it('signs and verifies valid tokens and rejects tampered/wrong-scope/wrong-org', () => {
      const token = signScopedToken('quote-pdf', 'q-1', 'org-1', 60, secret);
      expect(verifyScopedToken(token, 'quote-pdf', 'q-1', 'org-1', secret)).toBe(true);
      expect(verifyScopedToken(token, 'asset-file', 'q-1', 'org-1', secret)).toBe(false);
      expect(verifyScopedToken(token, 'quote-pdf', 'q-2', 'org-1', secret)).toBe(false);
      expect(verifyScopedToken(token, 'quote-pdf', 'q-1', 'org-2', secret)).toBe(false);
      expect(verifyScopedToken(undefined, 'quote-pdf', 'q-1', 'org-1', secret)).toBe(false);
    });

    it('rejects expired tokens', () => {
      const token = signScopedToken('quote-pdf', 'q-1', 'org-1', 1, secret);
      const [exp, sig] = token.split('.');
      const expiredToken = `${Number(exp) - 10_000}.${sig}`;
      expect(verifyScopedToken(expiredToken, 'quote-pdf', 'q-1', 'org-1', secret)).toBe(false);
    });

    it('requires strong non-default signing secret in production', () => {
      const prevNodeEnv = process.env.NODE_ENV;
      const prevSecret = process.env.TOKEN_HASH_SECRET;
      process.env.NODE_ENV = 'production';
      process.env.TOKEN_HASH_SECRET = 'a-super-secret-hash-secret-for-tokens';

      try {
        expect(() => resolveSigningSecret()).toThrow('non-default');
      } finally {
        process.env.NODE_ENV = prevNodeEnv;
        if (prevSecret !== undefined) process.env.TOKEN_HASH_SECRET = prevSecret;
        else delete process.env.TOKEN_HASH_SECRET;
      }
    });
  });

  describe('SSRF protection', () => {
    it('identifies private, loopback, link-local, and metadata IPs', () => {
      expect(isPrivateOrSpecialIp('127.0.0.1')).toBe(true);
      expect(isPrivateOrSpecialIp('10.0.0.1')).toBe(true);
      expect(isPrivateOrSpecialIp('172.16.5.4')).toBe(true);
      expect(isPrivateOrSpecialIp('192.168.1.10')).toBe(true);
      expect(isPrivateOrSpecialIp('169.254.169.254')).toBe(true);
      expect(isPrivateOrSpecialIp('::1')).toBe(true);
      expect(isPrivateOrSpecialIp('::ffff:127.0.0.1')).toBe(true);
      expect(isPrivateOrSpecialIp('fc00::1')).toBe(true);
      expect(isPrivateOrSpecialIp('fe80::1')).toBe(true);
      expect(isPrivateOrSpecialIp('93.184.216.34')).toBe(false);
    });

    it('blocks unsafe webhook URLs and allows public HTTPS URLs', async () => {
      await expect(assertSafeWebhookUrl('file:///etc/passwd')).rejects.toThrow(
        BadRequestException,
      );
      await expect(assertSafeWebhookUrl('https://localhost/hook')).rejects.toThrow(
        BadRequestException,
      );
      await expect(assertSafeWebhookUrl('https://127.0.0.1/hook')).rejects.toThrow(
        BadRequestException,
      );
      await expect(assertSafeWebhookUrl('https://169.254.169.254/latest/meta-data')).rejects.toThrow(
        BadRequestException,
      );
      await expect(assertSafeWebhookUrl('https://10.0.0.5/hook')).rejects.toThrow(
        BadRequestException,
      );
      await expect(assertSafeWebhookUrl('https://[::1]/hook')).rejects.toThrow(
        BadRequestException,
      );

      // DNS resolving to private IP must be blocked
      await expect(
        assertSafeWebhookUrl('https://internal.example.com/hook', {
          dnsLookup: async () => [{ address: '10.20.30.40', family: 4 }],
        }),
      ).rejects.toThrow(BadRequestException);

      // Public IP DNS resolution succeeds
      const parsed = await assertSafeWebhookUrl('https://hooks.example.com/triad', {
        dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
      });
      expect(parsed.hostname).toBe('hooks.example.com');
    });
  });
});
