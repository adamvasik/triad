import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../prisma/prisma.service';
import { User } from '@prisma/client';
import * as crypto from 'crypto';
import { authenticator } from 'otplib';
import { toDataURL } from 'qrcode';
import { encrypt, decrypt } from '@triad/utils/encryption';
import { hashToken } from '../utils/crypto';
import { constantTimeEqual } from '../../../common/security/signed-token.util';

@Injectable()
export class MfaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  private getEncryptionKey(): string {
    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production';
    const configured =
      this.configService.get<string>('ENCRYPTION_KEY') ||
      this.configService.get<string>('MFA_ENCRYPTION_KEY');

    if (configured) {
      if (isProduction && configured.length < 32) {
        throw new InternalServerErrorException(
          'ENCRYPTION_KEY must be at least 32 characters in production.',
        );
      }
      return configured;
    }

    if (isProduction) {
      throw new InternalServerErrorException(
        'ENCRYPTION_KEY (or MFA_ENCRYPTION_KEY) must be configured in production.',
      );
    }

    const devFallback = this.configService.get<string>('TOKEN_HASH_SECRET');
    if (devFallback && devFallback.length >= 16) {
      return devFallback;
    }

    throw new InternalServerErrorException(
      'ENCRYPTION_KEY (at least 16 characters) is required for MFA encryption.',
    );
  }

  /**
   * Sets up MFA for a user by generating a new secret and a QR code for their authenticator app.
   * The secret is stored encrypted and unconfirmed in the database.
   * @param user The user to set up MFA for.
   * @returns An object containing the QR code data URL.
   */
  async setupMfa(user: User) {
    const secret = authenticator.generateSecret();
    const encryptedSecret = await encrypt(secret, this.getEncryptionKey());

    // Replace any stale unconfirmed MFA devices for this user
    await this.prisma.mfaDevice.deleteMany({
      where: { userId: user.id, confirmed: false },
    });

    // Store the unconfirmed secret in the database
    await this.prisma.mfaDevice.create({
      data: {
        userId: user.id,
        type: 'totp',
        secretHash: encryptedSecret, // Storing encrypted secret, not a hash
        confirmed: false,
        label: `${user.email} - Triad 3D`,
      },
    });

    const appName = this.configService.get<string>('MFA_APP_NAME', 'Triad 3D');
    const otpAuthUrl = authenticator.keyuri(user.email, appName, secret);

    const qrCodeDataUrl = await toDataURL(otpAuthUrl);
    return { qrCodeDataUrl, otpAuthUrl, manualEntryKey: secret };
  }

  private normalizeBackupCode(code: string): string {
    return code.replace(/[\s-]+/g, '').trim().toUpperCase();
  }

  private generateBackupCodes(): { plain: string[]; hashes: string[] } {
    const plain: string[] = [];
    const hashes: string[] = [];
    for (let i = 0; i < 8; i++) {
      const hex = crypto.randomBytes(4).toString('hex').toUpperCase();
      plain.push(`${hex.slice(0, 4)}-${hex.slice(4, 8)}`);
      hashes.push(hashToken(hex));
    }
    return { plain, hashes };
  }

  private async verifyTotpOrBackupCode(
    mfaDevice: {
      id: string;
      secretHash: string;
      backupCodeHashes?: unknown;
    },
    rawCode: string,
  ): Promise<boolean> {
    const trimmed = rawCode.trim();
    const secret = await decrypt(mfaDevice.secretHash, this.getEncryptionKey());
    if (authenticator.verify({ token: trimmed, secret })) {
      await this.prisma.mfaDevice.update({
        where: { id: mfaDevice.id },
        data: { lastUsedAt: new Date() },
      });
      return true;
    }

    const storedHashes = Array.isArray(mfaDevice.backupCodeHashes)
      ? mfaDevice.backupCodeHashes.filter((h): h is string => typeof h === 'string')
      : [];
    if (storedHashes.length === 0) {
      return false;
    }

    const normalized = this.normalizeBackupCode(trimmed);
    if (!normalized) return false;
    const candidateHash = hashToken(normalized);

    const matchIndex = storedHashes.findIndex((stored) =>
      constantTimeEqual(stored, candidateHash),
    );
    if (matchIndex < 0) {
      return false;
    }

    const remaining = storedHashes.filter((_, idx) => idx !== matchIndex);
    await this.prisma.mfaDevice.update({
      where: { id: mfaDevice.id },
      data: {
        backupCodeHashes: remaining,
        lastUsedAt: new Date(),
      } as any,
    });
    return true;
  }

  /**
   * Confirms a user's MFA device by verifying the TOTP code they provide.
   * If the code is valid, the device is marked as confirmed and single-use backup codes are issued.
   * @param userId The ID of the user.
   * @param code The TOTP code from the authenticator app.
   * @returns An object indicating confirmation and one-time backup codes.
   */
  async confirmMfa(userId: string, code: string) {
    const mfaDevice = await this.prisma.mfaDevice.findFirst({
      where: { userId, confirmed: false },
      orderBy: { createdAt: 'desc' },
    });

    if (!mfaDevice) {
      throw new BadRequestException('MFA setup not initiated for this user.');
    }

    const secret = await decrypt(mfaDevice.secretHash, this.getEncryptionKey());
    const isValid = authenticator.verify({ token: code.trim(), secret });

    if (!isValid) {
      throw new UnauthorizedException('Invalid MFA code.');
    }

    const { plain: backupCodes, hashes: backupCodeHashes } = this.generateBackupCodes();

    // Mark the device as confirmed and store hashed backup recovery codes
    await this.prisma.mfaDevice.update({
      where: { id: mfaDevice.id },
      data: {
        confirmed: true,
        backupCodeHashes,
      } as any,
    });

    return { confirmed: true, backupCodes };
  }

  /**
   * Verifies a TOTP or single-use recovery code for a user who has MFA enabled.
   */
  async verifyMfaCode(userId: string, code: string): Promise<boolean> {
    const mfaDevice = await this.prisma.mfaDevice.findFirst({
      where: { userId, confirmed: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!mfaDevice) {
      throw new InternalServerErrorException('MFA is not enabled for this user.');
    }

    return this.verifyTotpOrBackupCode(mfaDevice, code);
  }

  async getMfaStatus(userId: string) {
    const devices = await this.prisma.mfaDevice.findMany({
      where: { userId, confirmed: true },
      select: {
        id: true,
        type: true,
        label: true,
        createdAt: true,
        lastUsedAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return {
      enabled: devices.length > 0,
      devices,
    };
  }

  async disableMfa(userId: string, code: string) {
    const mfaDevice = await this.prisma.mfaDevice.findFirst({
      where: { userId, confirmed: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!mfaDevice) {
      throw new BadRequestException('MFA is not enabled for this user.');
    }

    const isValid = await this.verifyTotpOrBackupCode(mfaDevice, code);
    if (!isValid) {
      throw new UnauthorizedException('Invalid MFA code.');
    }

    await this.prisma.mfaDevice.deleteMany({
      where: { userId, confirmed: true },
    });

    return { disabled: true };
  }
}