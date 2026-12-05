import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { authenticator } from 'otplib';
import { MfaService } from '../services/mfa.service';

describe('MfaService', () => {
  const mockPrisma: any = {
    mfaDevice: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
  };

  const mockConfigService: any = {
    get: jest.fn((key: string, def?: string) => {
      if (key === 'ENCRYPTION_KEY') return 'super-strong-mfa-encryption-key-32-chars!';
      if (key === 'MFA_APP_NAME') return 'TriadTest';
      return def;
    }),
  };

  let service: MfaService;
  let prevTokenHashSecret: string | undefined;

  beforeEach(() => {
    jest.clearAllMocks();
    prevTokenHashSecret = process.env.TOKEN_HASH_SECRET;
    process.env.TOKEN_HASH_SECRET = 'unit-test-token-hash-secret-123456';
    service = new MfaService(mockPrisma, mockConfigService);
  });

  afterEach(() => {
    if (prevTokenHashSecret !== undefined) {
      process.env.TOKEN_HASH_SECRET = prevTokenHashSecret;
    } else {
      delete process.env.TOKEN_HASH_SECRET;
    }
  });

  it('encrypts secret with AES-256-GCM on setup, confirms, reports status, and disables', async () => {
    let storedCipher = '';
    mockPrisma.mfaDevice.create.mockImplementation(async ({ data }: any) => {
      storedCipher = data.secretHash;
      return { id: 'dev-1', ...data };
    });

    const user: any = { id: 'u-1', email: 'ada@example.com' };
    const setupRes = await service.setupMfa(user);
    expect(setupRes.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(setupRes.manualEntryKey).toBeTruthy();
    expect(storedCipher).toMatch(/^v1:/);

    const secret = new URL(setupRes.otpAuthUrl).searchParams.get('secret')!;
    const validCode = authenticator.generate(secret);

    let storedBackupHashes: string[] = [];
    mockPrisma.mfaDevice.findFirst.mockResolvedValue({
      id: 'dev-1',
      userId: 'u-1',
      secretHash: storedCipher,
      confirmed: false,
    });
    mockPrisma.mfaDevice.update.mockImplementation(async ({ data }: any) => {
      if (Array.isArray(data?.backupCodeHashes)) {
        storedBackupHashes = data.backupCodeHashes;
      }
      return {};
    });

    const confirmRes = await service.confirmMfa('u-1', validCode);
    expect(confirmRes.confirmed).toBe(true);
    expect(confirmRes.backupCodes).toHaveLength(8);
    expect(storedBackupHashes).toHaveLength(8);

    mockPrisma.mfaDevice.findMany.mockResolvedValue([
      { id: 'dev-1', type: 'totp', label: 'ada', createdAt: new Date(), lastUsedAt: null },
    ]);
    const status = await service.getMfaStatus('u-1');
    expect(status.enabled).toBe(true);
    expect(status.devices).toHaveLength(1);

    // Single-use recovery code succeeds once and is consumed
    const firstBackupCode = confirmRes.backupCodes[0];
    mockPrisma.mfaDevice.findFirst.mockImplementation(async () => ({
      id: 'dev-1',
      userId: 'u-1',
      secretHash: storedCipher,
      backupCodeHashes: storedBackupHashes,
      confirmed: true,
    }));
    await expect(service.verifyMfaCode('u-1', firstBackupCode)).resolves.toBe(true);
    expect(storedBackupHashes).toHaveLength(7);
    await expect(service.verifyMfaCode('u-1', firstBackupCode)).resolves.toBe(false);

    mockPrisma.mfaDevice.findFirst.mockResolvedValue({
      id: 'dev-1',
      userId: 'u-1',
      secretHash: storedCipher,
      backupCodeHashes: storedBackupHashes,
      confirmed: true,
    });

    await expect(service.disableMfa('u-1', '000000')).rejects.toThrow(UnauthorizedException);
    const disabled = await service.disableMfa('u-1', validCode);
    expect(disabled.disabled).toBe(true);
    expect(mockPrisma.mfaDevice.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u-1', confirmed: true },
    });
  });

  it('throws BadRequestException when confirming without setup', async () => {
    mockPrisma.mfaDevice.findFirst.mockResolvedValue(null);
    await expect(service.confirmMfa('u-1', '123456')).rejects.toThrow(BadRequestException);
  });
});
