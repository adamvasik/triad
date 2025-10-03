import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { hashToken, makeToken } from '../utils/crypto';
import { add } from 'date-fns';

@Injectable()
export class ApiKeyService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Creates a new API key for a user.
   * @param userId The ID of the user.
   * @param name A descriptive name for the key.
   * @param expiresAt Optional expiration date for the key.
   * @returns An object containing the raw key and the created database record.
   */
  async createApiKey(userId: string, name: string, expiresAt?: Date) {
    const rawKey = `saas_${makeToken(32)}`; // "saas_" prefix for recognizability
    const keyHash = hashToken(rawKey);

    const apiKey = await this.prisma.apiKey.create({
      data: {
        userId,
        name,
        keyHash,
        expiresAt,
      },
    });

    // Return the raw key only this one time.
    return { rawKey, apiKey };
  }

  /**
   * Validates an API key.
   * @param rawKey The raw API key provided by the user.
   * @returns The user associated with the key if valid, otherwise throws an error.
   */
  async validateApiKey(rawKey: string) {
    const keyHash = hashToken(rawKey);
    const apiKey = await this.prisma.apiKey.findUnique({
      where: { keyHash },
      include: { user: true },
    });

    if (!apiKey) {
      throw new UnauthorizedException('Invalid API key.');
    }

    if (apiKey.revoked) {
      throw new UnauthorizedException('API key has been revoked.');
    }

    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      throw new UnauthorizedException('API key has expired.');
    }

    return apiKey.user;
  }

  /**
   * Lists all non-revoked API keys for a user.
   * @param userId The ID of the user.
   * @returns A list of API keys (without the raw key).
   */
  async listApiKeysForUser(userId: string) {
    return this.prisma.apiKey.findMany({
      where: { userId, revoked: false },
      select: {
        id: true,
        name: true,
        createdAt: true,
        expiresAt: true,
      },
    });
  }

  /**
   * Revokes an API key.
   * @param keyId The ID of the API key to revoke.
   * @param userId The ID of the user requesting the revocation (for authorization).
   * @returns The revoked API key record.
   */
  async revokeApiKey(keyId: string, userId: string) {
    // Ensure the key belongs to the user trying to revoke it
    const apiKey = await this.prisma.apiKey.findFirst({
      where: { id: keyId, userId },
    });

    if (!apiKey) {
      throw new UnauthorizedException('API key not found or you do not have permission to revoke it.');
    }

    return this.prisma.apiKey.update({
      where: { id: keyId },
      data: { revoked: true },
    });
  }
}