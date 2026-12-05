import { UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuthService } from '../auth.service';
import {
  signMfaChallengeToken,
  verifyMfaChallengeToken,
} from '../../../common/security/signed-token.util';

describe('AuthService hardening', () => {
  const mockUserService: any = {
    findOne: jest.fn(),
    create: jest.fn(),
  };
  const mockJwtService: any = {
    signAsync: jest.fn().mockResolvedValue('jwt-access-token'),
  };
  const mockTokensService: any = {
    createRefreshToken: jest.fn(),
    rotateRefreshToken: jest.fn(),
  };
  const mockPrisma: any = {
    session: {
      create: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    refreshToken: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    mfaDevice: {
      findFirst: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    verificationToken: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn().mockResolvedValue({ id: 'vt-1' }),
    },
    $transaction: jest.fn(async (fn: any) => fn(mockPrisma)),
  };
  const mockConfigService: any = {
    get: jest.fn((key: string) => {
      if (key === 'TOKEN_HASH_SECRET') return 'unit-test-signing-secret-123456';
      return undefined;
    }),
  };
  const mockMfaService: any = {
    verifyMfaCode: jest.fn(),
  };

  let service: AuthService;
  let prevTokenHashSecret: string | undefined;

  beforeEach(() => {
    jest.clearAllMocks();
    prevTokenHashSecret = process.env.TOKEN_HASH_SECRET;
    process.env.TOKEN_HASH_SECRET = 'unit-test-signing-secret-123456';
    service = new AuthService(
      mockUserService,
      mockJwtService,
      mockTokensService,
      mockPrisma,
      mockConfigService,
      mockMfaService,
    );
  });

  afterEach(() => {
    if (prevTokenHashSecret !== undefined) {
      process.env.TOKEN_HASH_SECRET = prevTokenHashSecret;
    } else {
      delete process.env.TOKEN_HASH_SECRET;
    }
  });

  it('rejects suspended users during login', async () => {
    const hash = await argon2.hash('correct-password');
    mockUserService.findOne.mockResolvedValue({
      id: 'user-1',
      email: 'suspended@example.com',
      passwordHash: hash,
      emailVerified: new Date(),
      isSuspended: true,
    });

    await expect(
      service.login('suspended@example.com', 'correct-password'),
    ).rejects.toThrow(UnauthorizedException);
    expect(mockPrisma.session.create).not.toHaveBeenCalled();
  });

  it('does NOT revoke all sessions when refresh token is merely expired', async () => {
    mockTokensService.rotateRefreshToken.mockResolvedValue({
      status: 'expired',
      userId: 'user-1',
    });

    await expect(service.refreshTokenHandler('raw-token')).rejects.toThrow(
      'Refresh token has expired.',
    );
    expect(mockPrisma.session.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.refreshToken.updateMany).not.toHaveBeenCalled();
  });

  it('revokes all sessions when an already-revoked refresh token is replayed', async () => {
    mockTokensService.rotateRefreshToken.mockResolvedValue({
      status: 'revoked_reuse',
      userId: 'user-1',
    });

    await expect(service.refreshTokenHandler('replayed-token')).rejects.toThrow(
      'token_reuse_detected',
    );
    expect(mockPrisma.session.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      data: { isValid: false },
    });
    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      data: { revoked: true },
    });
  });

  it('reuses the existing sessionId on refresh instead of spawning a new session row', async () => {
    mockTokensService.rotateRefreshToken.mockResolvedValue({
      status: 'ok',
      newRawToken: 'new-raw-refresh',
      newDbToken: { id: 'rt-2', userId: 'user-1', sessionId: 'sess-existing' },
      userId: 'user-1',
      sessionId: 'sess-existing',
    });

    const result = await service.refreshTokenHandler('old-raw-refresh', '1.2.3.4');
    expect(mockPrisma.session.create).not.toHaveBeenCalled();
    expect(mockJwtService.signAsync).toHaveBeenCalledWith({
      sub: 'user-1',
      sid: 'sess-existing',
    });
    expect(result.newRefreshToken).toBe('new-raw-refresh');
  });

  it('signs and verifies stateless MFA challenge tokens and rejects tampering', () => {
    const secret = 'stateless-mfa-test-secret-key-0001';
    const token = signMfaChallengeToken('user-99', secret, 300);
    expect(verifyMfaChallengeToken(token, secret)).toBe('user-99');

    const tampered = `${token.slice(0, -4)}zzzz`;
    expect(verifyMfaChallengeToken(tampered, secret)).toBeNull();
    expect(verifyMfaChallengeToken(token, 'wrong-secret')).toBeNull();
  });

  it('normalizes mixed-case and whitespace emails during login', async () => {
    const hash = await argon2.hash('correct-password');
    mockUserService.findOne.mockResolvedValueOnce({
      id: 'user-1',
      email: 'alice@example.com',
      passwordHash: hash,
      emailVerified: new Date(),
      isSuspended: false,
    });
    mockPrisma.mfaDevice.findFirst.mockResolvedValueOnce(null);
    mockPrisma.session.create.mockResolvedValueOnce({ id: 'sess-1' });
    mockTokensService.createRefreshToken.mockResolvedValueOnce({
      rawToken: 'rt-1',
    });
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'user-1',
      email: 'alice@example.com',
      memberships: [],
    });

    await service.login('  Alice@Example.COM ', 'correct-password');
    expect(mockUserService.findOne).toHaveBeenCalledWith({
      email: 'alice@example.com',
    });
  });

  it('resendVerificationEmail invalidates old tokens and sends a fresh email for unverified users only', async () => {
    const mockMail: any = {
      sendEmailVerification: jest.fn().mockResolvedValue(true),
    };
    const svc = new AuthService(
      mockUserService,
      mockJwtService,
      mockTokensService,
      mockPrisma,
      mockConfigService,
      mockMfaService,
      mockMail,
    );

    mockUserService.findOne.mockResolvedValueOnce({
      id: 'u-unverified',
      email: 'new@example.com',
      emailVerified: null,
    });
    await svc.resendVerificationEmail(' New@Example.com ');
    expect(mockPrisma.verificationToken.updateMany).toHaveBeenCalledWith({
      where: {
        userId: 'u-unverified',
        purpose: 'emailVerification',
        consumed: false,
      },
      data: { consumed: true },
    });
    expect(mockPrisma.verificationToken.create).toHaveBeenCalledTimes(1);
    expect(mockMail.sendEmailVerification).toHaveBeenCalledWith(
      'new@example.com',
      expect.any(String),
    );

    mockUserService.findOne.mockResolvedValueOnce({
      id: 'u-verified',
      email: 'done@example.com',
      emailVerified: new Date(),
    });
    await svc.resendVerificationEmail('done@example.com');
    expect(mockMail.sendEmailVerification).toHaveBeenCalledTimes(1);
  });
});
