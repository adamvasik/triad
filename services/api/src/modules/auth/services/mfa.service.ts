import { Injectable, InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../prisma/prisma.service';
import { User } from '@prisma/client';
import { authenticator } from 'otplib';
import { toDataURL } from 'qrcode';
import { encrypt, decrypt } from '@triad/utils/encryption';

@Injectable()
export class MfaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Sets up MFA for a user by generating a new secret and a QR code for their authenticator app.
   * The secret is stored encrypted and unconfirmed in the database.
   * @param user The user to set up MFA for.
   * @returns An object containing the QR code data URL.
   */
  async setupMfa(user: User) {
    const secret = authenticator.generateSecret();
    const encryptedSecret = await encrypt(secret);

    // Store the unconfirmed secret in the database
    await this.prisma.mfaDevice.create({
      data: {
        userId: user.id,
        type: 'totp',
        secretHash: encryptedSecret, // Storing encrypted secret, not a hash
        confirmed: false,
        label: `${user.email} - MySaaSApp`, // Example label
      },
    });

    const appName = this.configService.get<string>('MFA_APP_NAME', 'MySaaSPlatform');
    const otpAuthUrl = authenticator.keyuri(user.email, appName, secret);

    const qrCodeDataUrl = await toDataURL(otpAuthUrl);
    return { qrCodeDataUrl, otpAuthUrl };
  }

  /**
   * Confirms a user's MFA device by verifying the TOTP code they provide.
   * If the code is valid, the device is marked as confirmed.
   * @param userId The ID of the user.
   * @param code The TOTP code from the authenticator app.
   * @returns An object indicating success.
   */
  async confirmMfa(userId: string, code: string) {
    const mfaDevice = await this.prisma.mfaDevice.findFirst({
      where: { userId, confirmed: false },
    });

    if (!mfaDevice) {
      throw new InternalServerErrorException('MFA setup not initiated for this user.');
    }

    const secret = await decrypt(mfaDevice.secretHash);
    const isValid = authenticator.verify({ token: code, secret });

    if (!isValid) {
      throw new UnauthorizedException('Invalid MFA code.');
    }

    // Mark the device as confirmed
    await this.prisma.mfaDevice.update({
      where: { id: mfaDevice.id },
      data: { confirmed: true },
    });

    return { confirmed: true };
  }

  /**
   * Verifies a TOTP code for a user who has MFA enabled.
   * This is used during the second step of the login process.
   * @param userId The ID of the user.
   * @param code The TOTP code from the authenticator app.
   * @returns A boolean indicating if the code is valid.
   */
  async verifyMfaCode(userId: string, code: string): Promise<boolean> {
    const mfaDevice = await this.prisma.mfaDevice.findFirst({
      where: { userId, confirmed: true },
    });

    if (!mfaDevice) {
      // This should not happen if the login flow correctly identifies MFA is required.
      throw new InternalServerErrorException('MFA is not enabled for this user.');
    }

    const secret = await decrypt(mfaDevice.secretHash);
    return authenticator.verify({ token: code, secret });
  }
}