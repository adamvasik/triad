import {
  Injectable,
  UnauthorizedException,
  NotFoundException,
  ConflictException,
  InternalServerErrorException,
  Optional,
  Logger,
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
import { MailService } from '../mail/mail.service';
import {
  resolveSigningSecret,
  signMfaChallengeToken,
  verifyMfaChallengeToken,
} from '../../common/security/signed-token.util';
import { TRIAL_DURATION_DAYS } from '../billing/plan-limits.util';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
    private readonly tokensService: TokensService,
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly mfaService: MfaService,
    @Optional() private readonly mailService?: MailService,
  ) {}

  private isProduction(): boolean {
    return (
      this.configService.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production'
    );
  }

  async signupWithOrganization(input: {
    email: string;
    password: string;
    firstName?: string;
    lastName?: string;
  }) {
    const email = input.email.trim().toLowerCase();
    const existingUser = await this.userService.findOne({ email });
    if (existingUser) {
      throw new ConflictException('User with this email already exists.');
    }

    const passwordHash = await argon2.hash(input.password);
    const autoVerify =
      !this.isProduction() &&
      this.configService.get<string>('EMAIL_AUTO_VERIFY') === 'true';

    const rawVerificationToken = makeToken();
    const verificationTokenHash = hashToken(rawVerificationToken);

    const { user, organization } = await this.prisma.$transaction(async (tx) => {
      const createdOrg = await tx.organization.create({
        data: {
          name: `${input.firstName || email}'s Organization`,
          trialEndsAt: add(new Date(), { days: TRIAL_DURATION_DAYS }),
        },
      });

      const createdUser = await tx.user.create({
        data: {
          email,
          firstName: input.firstName,
          lastName: input.lastName,
          passwordHash,
          ...(autoVerify ? { emailVerified: new Date() } : {}),
        },
      });

      await tx.organizationMembership.create({
        data: {
          organizationId: createdOrg.id,
          userId: createdUser.id,
          role: 'OWNER',
        },
      });

      let ownerRole = await tx.role.findUnique({ where: { name: 'OWNER' } });
      if (!ownerRole) {
        ownerRole = await tx.role.create({
          data: { name: 'OWNER', description: 'Organization Owner' },
        });
      }

      await tx.userRole.create({
        data: {
          userId: createdUser.id,
          roleId: ownerRole.id,
        },
      });

      await tx.verificationToken.create({
        data: {
          userId: createdUser.id,
          tokenHash: verificationTokenHash,
          purpose: 'emailVerification',
          expiresAt: add(new Date(), { hours: 24 }),
        },
      });

      return { user: createdUser, organization: createdOrg };
    });

    let verificationSent = false;
    if (!autoVerify) {
      try {
        verificationSent =
          (await this.mailService?.sendEmailVerification(user.email, rawVerificationToken)) ??
          false;
      } catch (err: any) {
        this.logger.warn(`Verification email send failed for ${user.email}: ${err?.message}`);
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash: _, ...safeUser } = user;
    return {
      user: safeUser,
      organizationId: organization.id,
      verificationSent,
    };
  }

  /**
   * Handles user registration. Hashes the password with Argon2, creates the user,
   * and generates an email verification token.
   */
  async register(createUserDto: CreateUserDto & { orgRole?: 'OWNER' | 'ADMIN' | 'MEMBER' | 'BILLING' }) {
    const email = createUserDto.email.trim().toLowerCase();

    const existingUser = await this.userService.findOne({ email });
    if (existingUser) {
      throw new ConflictException('User with this email already exists.');
    }

    const createdUser = await this.userService.create({ ...createUserDto, email });
    const autoVerify =
      !this.isProduction() && this.configService.get<string>('EMAIL_AUTO_VERIFY') === 'true';
    const user = autoVerify
      ? await this.prisma.user.update({
          where: { id: createdUser.id },
          data: { emailVerified: new Date() },
        })
      : createdUser;

    let ownerRole = await this.prisma.role.findUnique({ where: { name: 'OWNER' } });
    if (!ownerRole) {
      ownerRole = await this.prisma.role.create({
        data: { name: 'OWNER', description: 'Organization Owner' },
      });
    }

    await this.prisma.userRole.create({
      data: {
        userId: user.id,
        roleId: ownerRole.id,
      },
    });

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

    let verificationSent = false;
    if (!autoVerify) {
      verificationSent =
        (await this.mailService?.sendEmailVerification(user.email, rawVerificationToken)) ??
        false;
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash: _, ...result } = user;
    return { user: result, verificationSent };
  }

  /**
   * Handles user login. Validates credentials, creates a session, and returns
   * an access token and a refresh token.
   */
  async login(email: string, pass: string, ip?: string, userAgent?: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.userService.findOne({ email: normalizedEmail });
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    const isPasswordValid = await argon2.verify(user.passwordHash, pass);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    if (user.isSuspended) {
      throw new UnauthorizedException('Account is suspended.');
    }

    if (!user.emailVerified) {
      throw new UnauthorizedException('Please verify your email before logging in.');
    }

    const mfaDevice = await this.prisma.mfaDevice.findFirst({
      where: { userId: user.id, confirmed: true },
    });

    if (mfaDevice) {
      const tempSessionId = signMfaChallengeToken(
        user.id,
        resolveSigningSecret(this.configService),
        300,
      );
      return { mfaRequired: true, tempSessionId };
    }

    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        ip,
        userAgent,
      },
    });

    const { rawToken: refreshToken } = await this.tokensService.createRefreshToken(
      user.id,
      session.id,
      ip,
    );
    const accessToken = await this._createAccessToken(user.id, session.id);
    const profile = await this.getUserProfile(user.id);

    return {
      accessToken,
      refreshToken,
      user: profile,
    };
  }

  async getUserProfile(userId: string) {
    const fullUser = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        emailVerified: true,
        createdAt: true,
        memberships: {
          include: {
            organization: {
              select: {
                id: true,
                name: true,
                plan: true,
                status: true,
                webhookUrl: true,
              },
            },
          },
        },
      },
    });
    if (!fullUser) return null;
    const { memberships, ...rest } = fullUser;
    return {
      ...rest,
      name: fullUser.firstName,
      organizations: memberships.map((m) => ({
        ...m.organization,
        role: m.role,
      })),
    };
  }

  /**
   * Handles refresh token rotation and strict reuse detection.
   * Only replays of an already-revoked token trigger global session revocation.
   */
  async refreshTokenHandler(rawRefreshToken: string, ip?: string) {
    const rotationResult = await this.tokensService.rotateRefreshToken(rawRefreshToken, ip);

    if (rotationResult.status === 'revoked_reuse') {
      this.logger.warn(`Refresh token reuse detected for user ${rotationResult.userId}`);
      await this.revokeAllUserSessions(rotationResult.userId);
      throw new UnauthorizedException('token_reuse_detected');
    }

    if (rotationResult.status === 'expired') {
      throw new UnauthorizedException('Refresh token has expired.');
    }

    if (rotationResult.status === 'user_suspended') {
      throw new UnauthorizedException('Account is suspended.');
    }

    if (rotationResult.status === 'session_invalid') {
      throw new UnauthorizedException('Session has been revoked.');
    }

    if (rotationResult.status !== 'ok') {
      throw new UnauthorizedException('Invalid refresh token.');
    }

    const newAccessToken = await this._createAccessToken(
      rotationResult.userId,
      rotationResult.sessionId,
    );
    return {
      accessToken: newAccessToken,
      newRefreshToken: rotationResult.newRawToken,
    };
  }

  async logout(rawRefreshToken: string) {
    const tokenHash = hashToken(rawRefreshToken);
    const token = await this.prisma.refreshToken.findFirst({
      where: { tokenHash, revoked: false },
    });

    if (!token) {
      return { success: true };
    }

    await this.prisma.refreshToken.update({
      where: { id: token.id },
      data: { revoked: true },
    });
    if (token.sessionId) {
      await this.prisma.session.updateMany({
        where: { id: token.sessionId },
        data: { isValid: false },
      });
    }

    return { success: true };
  }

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

  async resendVerificationEmail(email: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.userService.findOne({ email: normalizedEmail });
    if (user && !user.emailVerified) {
      await this.prisma.verificationToken.updateMany({
        where: {
          userId: user.id,
          purpose: 'emailVerification',
          consumed: false,
        },
        data: { consumed: true },
      });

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

      try {
        await this.mailService?.sendEmailVerification(user.email, rawVerificationToken);
      } catch (err: any) {
        this.logger.warn(
          `Resend verification email failed for ${user.email}: ${err?.message}`,
        );
      }
    }
    return { success: true };
  }

  private async _createAccessToken(userId: string, sessionId: string): Promise<string> {
    const payload = { sub: userId, sid: sessionId };
    return this.jwtService.signAsync(payload);
  }

  async verifyMfaAndLogin(tempSessionId: string, code: string, ip?: string, userAgent?: string) {
    const userId = verifyMfaChallengeToken(
      tempSessionId,
      resolveSigningSecret(this.configService),
    );
    if (!userId) {
      throw new UnauthorizedException('MFA session is invalid or has expired.');
    }

    const user = await this.userService.findOne({ id: userId });
    if (!user) {
      throw new InternalServerErrorException();
    }
    if (user.isSuspended) {
      throw new UnauthorizedException('Account is suspended.');
    }

    const isMfaCodeValid = await this.mfaService.verifyMfaCode(userId, code);
    if (!isMfaCodeValid) {
      throw new UnauthorizedException('Invalid MFA code.');
    }

    const session = await this.prisma.session.create({
      data: { userId, ip, userAgent },
    });

    const { rawToken: refreshToken } = await this.tokensService.createRefreshToken(
      user.id,
      session.id,
      ip,
    );
    const accessToken = await this._createAccessToken(user.id, session.id);
    const profile = await this.getUserProfile(user.id);

    return {
      accessToken,
      refreshToken,
      user: profile,
    };
  }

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
      throw new UnauthorizedException(
        'Session not found or you do not have permission to revoke it.',
      );
    }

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

  async requestPasswordReset(email: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.userService.findOne({ email: normalizedEmail });
    if (user) {
      await this.prisma.passwordResetToken.updateMany({
        where: { userId: user.id, used: false },
        data: { used: true },
      });

      const rawResetToken = makeToken();
      const tokenHash = hashToken(rawResetToken);
      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt: add(new Date(), { hours: 1 }),
        },
      });
      await this.mailService?.sendPasswordReset(user.email, rawResetToken);
    }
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
      await tx.user.update({
        where: { id: resetToken.userId },
        data: { passwordHash },
      });
      await tx.passwordResetToken.update({
        where: { id: resetToken.id },
        data: { used: true },
      });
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
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.userService.findOne({ email: normalizedEmail });
    if (user && user.passwordHash && (await argon2.verify(user.passwordHash, pass))) {
      const { passwordHash, ...result } = user;
      return result;
    }
    return null;
  }
}
