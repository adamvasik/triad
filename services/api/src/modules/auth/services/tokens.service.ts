import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { hashToken, makeToken } from '../utils/crypto';
import { add } from 'date-fns';
import { RefreshToken, Prisma } from '@prisma/client';

export type RotateRefreshResult =
  | { status: 'ok'; newRawToken: string; newDbToken: RefreshToken; userId: string; sessionId: string }
  | { status: 'not_found' }
  | { status: 'expired'; userId: string }
  | { status: 'revoked_reuse'; userId: string }
  | { status: 'session_invalid'; userId: string }
  | { status: 'user_suspended'; userId: string };

@Injectable()
export class TokensService {
  constructor(private readonly prisma: PrismaService) {}

  async createRefreshToken(
    userId: string,
    sessionId: string,
    ip?: string,
  ): Promise<{ rawToken: string; dbToken: RefreshToken }> {
    return this._createRefreshTokenInTx(this.prisma, userId, sessionId, ip);
  }

  private async _createRefreshTokenInTx(
    prisma: Prisma.TransactionClient,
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
   * Atomically rotates a refresh token using conditional update (`revoked: false`)
   * so concurrent replays are detected safely and cannot both succeed.
   */
  async rotateRefreshToken(
    oldRawToken: string,
    ip?: string,
  ): Promise<RotateRefreshResult> {
    const oldTokenHash = hashToken(oldRawToken);

    return this.prisma.$transaction(async (tx) => {
      const oldDbToken = await tx.refreshToken.findUnique({
        where: { tokenHash: oldTokenHash },
        include: {
          session: { select: { id: true, isValid: true } },
          user: { select: { id: true, isSuspended: true } },
        },
      });

      if (!oldDbToken) {
        return { status: 'not_found' };
      }

      if (oldDbToken.revoked) {
        return { status: 'revoked_reuse', userId: oldDbToken.userId };
      }

      if (oldDbToken.expiresAt <= new Date()) {
        await tx.refreshToken.updateMany({
          where: { id: oldDbToken.id, revoked: false },
          data: { revoked: true },
        });
        return { status: 'expired', userId: oldDbToken.userId };
      }

      if (oldDbToken.user?.isSuspended) {
        return { status: 'user_suspended', userId: oldDbToken.userId };
      }

      if (!oldDbToken.sessionId || (oldDbToken.session && !oldDbToken.session.isValid)) {
        return { status: 'session_invalid', userId: oldDbToken.userId };
      }

      // Atomic conditional revocation prevents parallel race conditions
      const conditionalRevoke = await tx.refreshToken.updateMany({
        where: { id: oldDbToken.id, revoked: false },
        data: { revoked: true },
      });

      if (conditionalRevoke.count !== 1) {
        return { status: 'revoked_reuse', userId: oldDbToken.userId };
      }

      const { rawToken: newRawToken, dbToken: newDbToken } =
        await this._createRefreshTokenInTx(
          tx,
          oldDbToken.userId,
          oldDbToken.sessionId,
          ip,
        );

      await tx.refreshToken.update({
        where: { id: oldDbToken.id },
        data: { replacedById: newDbToken.id },
      });

      await tx.session.update({
        where: { id: oldDbToken.sessionId },
        data: { lastSeenAt: new Date(), ...(ip ? { ip } : {}) },
      });

      return {
        status: 'ok',
        newRawToken,
        newDbToken,
        userId: oldDbToken.userId,
        sessionId: oldDbToken.sessionId,
      };
    });
  }

  async findTokenByHash(tokenHash: string): Promise<RefreshToken | null> {
    return this.prisma.refreshToken.findUnique({
      where: {
        tokenHash,
      },
    });
  }

  async revokeTokensForUser(userId: string) {
    return this.prisma.refreshToken.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    });
  }
}
