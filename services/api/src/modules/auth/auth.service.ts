import {
  Injectable,
  UnauthorizedException,
  NotFoundException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { UserService } from '../user/user.service';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { TokensService } from './services/tokens.service';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { hashToken, makeToken } from './utils/crypto';
import { add } from 'date-fns';
import { CreateUserDto } from '../user/dto/create-user.dto';
import { MfaService } from './services/mfa.service';

@Injectable()
export class AuthService {
  private tempMfaSessions = new Map<string, { userId: string; expires: Date }>();

  constructor(
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
    private readonly tokensService: TokensService,
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly mfaService: MfaService,
  ) {}

  /**
   * Handles user registration. Hashes the password with Argon2, creates the user,
   * and generates an email verification token.
   */
  async register(createUserDto: CreateUserDto) {
    const { email, password, organizationId } = createUserDto;

    // Check if user already exists
    const existingUser = await this.userService.findOne({ email });
    if (existingUser) {
      throw new ConflictException('User with this email already exists.');
    }

    // Create user - UserService now handles hashing
    const user = await this.userService.create(createUserDto);

    // Find or create the OWNER role
    let ownerRole = await this.prisma.role.findUnique({ where: { name: 'OWNER' } });
    if (!ownerRole) {
      ownerRole = await this.prisma.role.create({
        data: { name: 'OWNER', description: 'Organization Owner' },
      });
    }

    // Assign the OWNER role to the new user
    await this.prisma.userRole.create({
      data: {
        userId: user.id,
        roleId: ownerRole.id,
      },
    });

    // Create verification token
    const rawVerificationToken = makeToken();
    const verificationTokenHash = hashToken(rawVerificationToken);
    await this.prisma.verificationToken.create({
      data: {
        userId: user.id,
        tokenHash: verificationTokenHash,
        purpose: 'emailVerification',
        expiresAt: add(new Date(), { hours: 24 }),
      },
    });

    // In a real app, you would email the rawVerificationToken to the user here.
    // For this implementation, we'll just confirm it was created.
    
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash: _, ...result } = user;
    return { user: result, verificationSent: true };
  }

  /**
   * Handles user login. Validates credentials, creates a session, and returns
   * an access token and a refresh token.
   */
  async login(email: string, pass: string, ip?: string, userAgent?: string) {
    const user = await this.userService.findOne({ email });
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    const isPasswordValid = await argon2.verify(user.passwordHash, pass);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    if (!user.emailVerified) {
      // Or handle this case differently, e.g., resend verification email
      throw new UnauthorizedException('Please verify your email before logging in.');
    }

    // Check if user has MFA enabled
    const mfaDevice = await this.prisma.mfaDevice.findFirst({
      where: { userId: user.id, confirmed: true },
    });

    if (mfaDevice) {
      const tempSessionId = makeToken(32);
      // Temporary session valid for 5 minutes
      this.tempMfaSessions.set(tempSessionId, { userId: user.id, expires: add(new Date(), { minutes: 5 }) });
      return { mfaRequired: true, tempSessionId };
    }
    
    // Create a new session for this login
    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        ip,
        userAgent,
      },
    });

    // Create tokens
    const { rawToken: refreshToken } = await this.tokensService.createRefreshToken(user.id, session.id, ip);
    const accessToken = await this._createAccessToken(user.id, session.id);

    return {
      accessToken,
      refreshToken,
      user: { id: user.id, email: user.email, name: user.firstName },
    };
  }

  /**
   * Handles refresh token rotation and reuse detection.
   */
  async refreshTokenHandler(rawRefreshToken: string, ip?: string) {
    // 1. Attempt to rotate the token.
    const rotationResult = await this.tokensService.rotateRefreshToken(rawRefreshToken, ip);

    // 2. If rotation fails, it might be a reused token.
    if (!rotationResult) {
      const tokenHash = hashToken(rawRefreshToken);
      const reusedToken = await this.tokensService.findTokenByHash(tokenHash);

      // If the token exists in the DB (but was invalid for rotation), it's a reuse attempt.
      if (reusedToken) {
        // Critical security measure: Revoke all sessions for this user.
        await this.prisma.session.updateMany({
          where: { userId: reusedToken.userId },
          data: { isValid: false },
        });
        await this.tokensService.revokeTokensForUser(reusedToken.userId);
        throw new UnauthorizedException('token_reuse_detected');
      }
      // If the token was not found at all, it's simply invalid.
      throw new UnauthorizedException('Invalid refresh token.');
    }

    // 3. If rotation succeeds, issue a new access token.
    const { newDbToken, newRawToken } = rotationResult;
    const session = await this.prisma.session.create({
      data: {
        userId: newDbToken.userId,
        ip,
      },
    });
    const newAccessToken = await this._createAccessToken(newDbToken.userId, session.id);
    return {
      accessToken: newAccessToken,
      newRefreshToken: newRawToken,
    };
  }

  /**
   * Handles user logout by revoking the provided refresh token.
   */
  async logout(rawRefreshToken: string) {
    const tokenHash = hashToken(rawRefreshToken);
    const token = await this.prisma.refreshToken.findFirst({
        where: { tokenHash, revoked: false },
    });

    if (!token) {
        // Even if token is not found, we can return success to not leak information.
        return { success: true };
    }

    // Revoke the token and invalidate its session
    await this.prisma.refreshToken.update({
        where: { id: token.id },
        data: { revoked: true },
    });
    if (token.sessionId) {
        await this.prisma.session.update({
            where: { id: token.sessionId },
            data: { isValid: false },
        });
    }

    return { success: true };
  }

  /**
   * Verifies an email verification token.
   */
  async verifyEmail(token: string) {
    const tokenHash = hashToken(token);
    const verificationToken = await this.prisma.verificationToken.findFirst({
      where: {
        tokenHash,
        purpose: 'emailVerification',
        expiresAt: { gt: new Date() },
        consumed: false,
      },
    });

    if (!verificationToken) {
      throw new NotFoundException('Verification token is invalid or has expired.');
    }

    // Mark user as verified and consume the token
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: verificationToken.userId },
        data: { emailVerified: new Date() },
      });
      await tx.verificationToken.update({
        where: { id: verificationToken.id },
        data: { consumed: true },
      });
    });

    return { verified: true };
  }

  /**
   * Creates a JWT access token.
   */
  private async _createAccessToken(userId: string, sessionId: string): Promise<string> {
    const payload = { sub: userId, sid: sessionId };
    return this.jwtService.signAsync(payload);
  }

  async verifyMfaAndLogin(tempSessionId: string, code: string, ip?: string, userAgent?: string) {
    const tempSession = this.tempMfaSessions.get(tempSessionId);

    // Clean up used or expired sessions
    this.tempMfaSessions.delete(tempSessionId);
    this._cleanupExpiredTempSessions();

    if (!tempSession || tempSession.expires < new Date()) {
      throw new UnauthorizedException('MFA session is invalid or has expired.');
    }

    const { userId } = tempSession;
    const isMfaCodeValid = await this.mfaService.verifyMfaCode(userId, code);

    if (!isMfaCodeValid) {
      throw new UnauthorizedException('Invalid MFA code.');
    }

    const user = await this.userService.findOne({ id: userId });
    if (!user) {
      // This should be an impossible state if the temp session was valid
      throw new InternalServerErrorException();
    }

    // MFA code is valid, proceed with creating a real session and tokens
    const session = await this.prisma.session.create({
      data: { userId, ip, userAgent },
    });

    const { rawToken: refreshToken } = await this.tokensService.createRefreshToken(user.id, session.id, ip);
    const accessToken = await this._createAccessToken(user.id, session.id);

    return {
      accessToken,
      refreshToken,
      user: { id: user.id, email: user.email, name: user.firstName },
    };
  }

  private _cleanupExpiredTempSessions() {
    const now = new Date();
    for (const [key, session] of this.tempMfaSessions.entries()) {
      if (session.expires < now) {
        this.tempMfaSessions.delete(key);
      }
    }
  }

  // --- Session Management Methods ---

  async listUserSessions(userId: string) {
    return this.prisma.session.findMany({
      where: { userId, isValid: true },
      select: {
        id: true,
        ip: true,
        userAgent: true,
        isValid: true,
        createdAt: true,
        lastSeenAt: true,
      },
      orderBy: {
        lastSeenAt: 'desc',
      },
    });
  }

  async revokeUserSession(userId: string, sessionId: string) {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      throw new UnauthorizedException('Session not found or you do not have permission to revoke it.');
    }

    // Invalidate the session and revoke all associated refresh tokens
    await this.prisma.$transaction(async (tx) => {
      await tx.session.update({
        where: { id: sessionId },
        data: { isValid: false },
      });
      await tx.refreshToken.updateMany({
        where: { sessionId },
        data: { revoked: true },
      });
    });

    return { success: true };
  }

  async revokeAllUserSessions(userId: string) {
    // This is an admin action, so we don't check for ownership.
    // The check is handled by the RolesGuard at the controller level.
    await this.prisma.$transaction(async (tx) => {
      await tx.session.updateMany({
        where: { userId },
        data: { isValid: false },
      });
      await tx.refreshToken.updateMany({
        where: { userId },
        data: { revoked: true },
      });
    });
    return { success: true };
  }
  
  // --- Password Reset Methods ---

  async requestPasswordReset(email: string) {
    const user = await this.userService.findOne({ email });
    if (user) {
      // User found, create a reset token
      const rawResetToken = makeToken();
      const tokenHash = hashToken(rawResetToken);
      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt: add(new Date(), { hours: 1 }), // Token valid for 1 hour
        },
      });
      // In a real app, email the rawResetToken to the user here.
    }
    // To prevent user enumeration, always return a success response.
    return { success: true };
  }

  async confirmPasswordReset(token: string, newPassword: string) {
    const tokenHash = hashToken(token);
    const resetToken = await this.prisma.passwordResetToken.findFirst({
      where: {
        tokenHash,
        expiresAt: { gt: new Date() },
        used: false,
      },
    });

    if (!resetToken) {
      throw new UnauthorizedException('Password reset token is invalid or has expired.');
    }

    const passwordHash = await argon2.hash(newPassword);

    await this.prisma.$transaction(async (tx) => {
      // Update the user's password
      await tx.user.update({
        where: { id: resetToken.userId },
        data: { passwordHash },
      });
      // Mark the token as used
      await tx.passwordResetToken.update({
        where: { id: resetToken.id },
        data: { used: true },
      });
      // Invalidate all sessions and refresh tokens for the user
      await tx.session.updateMany({
        where: { userId: resetToken.userId },
        data: { isValid: false },
      });
      await tx.refreshToken.updateMany({
        where: { userId: resetToken.userId },
        data: { revoked: true },
      });
    });

    return { success: true };
  }

  async validateUser(email: string, pass: string): Promise<any> {
    const user = await this.userService.findOne({ email });
    if (user && user.passwordHash && await argon2.verify(user.passwordHash, pass)) {
      const { passwordHash, ...result } = user;
      return result;
    }
    return null;
  }
}