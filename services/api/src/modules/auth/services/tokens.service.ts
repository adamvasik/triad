import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { hashToken, makeToken } from '../utils/crypto';
import { add } from 'date-fns';
import { RefreshToken } from '@prisma/client';

@Injectable()
export class TokensService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Creates a new refresh token for a user.
   * @param userId The ID of the user.
   * @param sessionId The ID of the session to associate the token with.
   * @param ip The IP address of the client.
   * @returns An object containing the raw token and the created database record.
   */
  async createRefreshToken(
    userId: string,
    sessionId: string,
    ip?: string,
  ): Promise<{ rawToken: string; dbToken: RefreshToken }> {
    return this._createRefreshTokenInTx(this.prisma, userId, sessionId, ip);
  }

  private async _createRefreshTokenInTx(
    prisma: Omit<PrismaService, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>,
    userId: string,
    sessionId: string,
    ip?: string,
  ): Promise<{ rawToken: string; dbToken: RefreshToken }> {
    const rawToken = makeToken();
    const tokenHash = hashToken(rawToken);

    const REFRESH_TOKEN_TTL_DAYS = parseInt(
      process.env.REFRESH_TOKEN_TTL_DAYS || '14',
      10,
    );

    const dbToken = await prisma.refreshToken.create({
      data: {
        userId,
        sessionId,
        tokenHash,
        ip,
        expiresAt: add(new Date(), { days: REFRESH_TOKEN_TTL_DAYS }),
      },
    });

    return { rawToken, dbToken };
  }

  /**
   * Rotates a refresh token. It finds the old token, revokes it, and creates a new one
   * in a single atomic transaction.
   * @param oldRawToken The raw refresh token to rotate.
   * @param ip The IP address of the client.
   * @returns A new raw token if the old one was valid, or null if it was not found, expired, or already revoked.
   */
  async rotateRefreshToken(
    oldRawToken: string,
    ip?: string,
  ): Promise<{ newRawToken: string; newDbToken: RefreshToken } | null> {
    const oldTokenHash = hashToken(oldRawToken);

    return this.prisma.$transaction(async (tx) => {
      // 1. Find the original token.
      const oldDbToken = await tx.refreshToken.findFirst({
        where: {
          tokenHash: oldTokenHash,
          revoked: false,
          expiresAt: { gt: new Date() },
        },
      });

      // If token doesn't exist, is expired, or already revoked, it's invalid.
      if (!oldDbToken) {
        // The caller should handle potential token reuse by checking for the hash in the DB.
        return null;
      }

      if (!oldDbToken.sessionId) {
        return null;
      }

      // 2. Revoke the old token.
      await tx.refreshToken.update({
        where: { id: oldDbToken.id },
        data: { revoked: true },
      });

      // 3. Create a new token.
      const { rawToken: newRawToken, dbToken: newDbToken } =
        await this._createRefreshTokenInTx(
          tx,
          oldDbToken.userId,
          oldDbToken.sessionId,
          ip,
        );
      
      // 4. Link the old token to the new one for tracking.
      await tx.refreshToken.update({
        where: { id: oldDbToken.id },
        data: { replacedById: newDbToken.id },
      });

      return { newRawToken, newDbToken };
    });
  }

  /**
   * Finds a refresh token by its hash. This is useful for reuse detection.
   * @param tokenHash The hashed token to find.
   * @returns The refresh token record if found, otherwise null.
   */
  async findTokenByHash(tokenHash: string): Promise<RefreshToken | null> {
    return this.prisma.refreshToken.findUnique({
      where: {
        tokenHash,
      },
    });
  }

  /**
   * Revokes all tokens belonging to a specific user.
   * @param userId The ID of the user whose tokens should be revoked.
   * @returns The result of the update operation.
   */
  async revokeTokensForUser(userId: string) {
    return this.prisma.refreshToken.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    });
  }
}