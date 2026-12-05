import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Res,
  Req,
  Get,
  Query,
  Ip,
  UnauthorizedException,
  UseGuards,
  Delete,
  Param,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response, Request } from 'express';
import { AuthService } from './auth.service';
import { MfaService } from './services/mfa.service';
import { ApiKeyService } from './services/apiKey.service';
import { LoginDto, SignUpDto } from './dto/auth.dto';
import { MfaConfirmationDto, MfaVerifyDto } from './dto/mfa.dto';
import { makeToken } from '@triad/utils/crypto';
import { CreateApiKeyDto } from './dto/api-key.dto';
import {
  RequestPasswordResetDto,
  ConfirmPasswordResetDto,
} from './dto/password-reset.dto';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import type { User } from '@prisma/client';
import { GetUser } from './decorators/get-user.decorator';
import { constantTimeEqual } from '../../common/security/signed-token.util';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly mfaService: MfaService,
    private readonly apiKeyService: ApiKeyService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('signup')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.CREATED)
  async signup(@Body() signUpDto: SignUpDto) {
    const { email, password, firstName, lastName } = signUpDto;

    const { user, organizationId, verificationSent } =
      await this.authService.signupWithOrganization({
        email,
        password,
        firstName,
        lastName,
      });

    return {
      success: true,
      userId: user.id,
      organizationId,
      verificationSent,
    };
  }

  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() loginDto: LoginDto,
    @Res({ passthrough: true }) response: Response,
    @Ip() ip: string,
    @Req() request: Request,
  ) {
    const { email, password } = loginDto;
    const userAgent = request.headers['user-agent'];
    const result = await this.authService.login(
      email,
      password,
      ip,
      userAgent,
    );

    if (result.mfaRequired) {
      return {
        success: true,
        mfaRequired: true,
        tempSessionId: result.tempSessionId,
      };
    }

    const { accessToken, refreshToken, user } = result;
    if (refreshToken) {
      this._setRefreshTokenCookie(response, refreshToken);
    }
    this._setCsrfTokenCookie(response);

    return {
      success: true,
      accessToken,
      user,
    };
  }
  
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Ip() ip: string,
  ) {
    const oldRefreshToken = request.cookies['refreshToken'];
    const csrfTokenFromCookie = request.cookies['csrfToken'];
    const csrfTokenHeaderRaw = request.headers['x-csrf-token'];
    const csrfTokenFromHeader = Array.isArray(csrfTokenHeaderRaw)
      ? csrfTokenHeaderRaw[0]
      : csrfTokenHeaderRaw;

    if (!oldRefreshToken) {
      throw new UnauthorizedException('Refresh token not found.');
    }
    if (
      !csrfTokenFromCookie ||
      !csrfTokenFromHeader ||
      !constantTimeEqual(csrfTokenFromCookie, csrfTokenFromHeader)
    ) {
      throw new UnauthorizedException('Invalid CSRF token.');
    }

    const { accessToken, newRefreshToken } = await this.authService.refreshTokenHandler(oldRefreshToken, ip);
    
    this._setRefreshTokenCookie(response, newRefreshToken);
    this._setCsrfTokenCookie(response); // Re-issue a new CSRF token
    
    return {
      success: true,
      accessToken,
    };
  }
  
  @UseGuards(JwtAuthGuard)
  @Get('me')
  @HttpCode(HttpStatus.OK)
  async getMe(@GetUser() user: User) {
    const profile = await this.authService.getUserProfile(user.id);
    return {
      success: true,
      user: profile,
    };
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ) {
    const { refreshToken, csrfToken } = request.cookies;
    const csrfTokenHeaderRaw = request.headers['x-csrf-token'];
    const csrfTokenFromHeader = Array.isArray(csrfTokenHeaderRaw)
      ? csrfTokenHeaderRaw[0]
      : csrfTokenHeaderRaw;

    // CSRF protection is important on logout to prevent malicious sites
    // from logging a user out without their consent.
    if (
      !csrfToken ||
      !csrfTokenFromHeader ||
      !constantTimeEqual(csrfToken, csrfTokenFromHeader)
    ) {
      throw new UnauthorizedException('Invalid CSRF token.');
    }

    if (refreshToken) {
      await this.authService.logout(refreshToken);
    }
    response.cookie('refreshToken', '', { ...this._getRefreshTokenCookieOptions(), maxAge: 0 });
    response.clearCookie('csrfToken', this._getCsrfCookieOptions());
    return { success: true };
  }

  @Get('verify')
  @HttpCode(HttpStatus.OK)
  async verify(@Query('token') token: string) {
    if (!token) {
      throw new UnauthorizedException('Verification token is missing.');
    }
    const result = await this.authService.verifyEmail(token);
    return { success: true, ...result };
  }

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  async verifyPost(@Body('token') token: string) {
    if (!token) {
      throw new UnauthorizedException('Verification token is missing.');
    }
    const result = await this.authService.verifyEmail(token);
    return { success: true, ...result };
  }

  @Post('verify/resend')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async resendVerification(@Body() body: RequestPasswordResetDto) {
    await this.authService.resendVerificationEmail(body.email);
    return { success: true };
  }

  // --- Cookie & CSRF Helper Methods ---

  private _getRefreshTokenCookieOptions() {
    const isProduction = this.configService.get('NODE_ENV') === 'production';
    return {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax' as const,
      path: this.configService.get<string>('REFRESH_COOKIE_PATH', '/'),
      maxAge: parseInt(this.configService.get('REFRESH_TOKEN_TTL_DAYS', '14')) * 24 * 60 * 60 * 1000,
    };
  }

  private _getCsrfCookieOptions() {
    const isProduction = this.configService.get('NODE_ENV') === 'production';
    return {
      httpOnly: false, // Must be readable by client-side JS
      secure: isProduction,
      sameSite: 'lax' as const,
      path: '/', // Make it available to the whole site for JS to read
      maxAge: parseInt(this.configService.get('REFRESH_TOKEN_TTL_DAYS', '14')) * 24 * 60 * 60 * 1000,
    };
  }

  private _setRefreshTokenCookie(response: Response, token: string) {
    response.cookie('refreshToken', token, this._getRefreshTokenCookieOptions());
  }

  private _setCsrfTokenCookie(response: Response) {
    const csrfToken = makeToken(16);
    response.cookie('csrfToken', csrfToken, this._getCsrfCookieOptions());
  }

  // --- MFA Endpoints ---

  @Get('mfa/status')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getMfaStatus(@GetUser() user: User) {
    const status = await this.mfaService.getMfaStatus(user.id);
    return { success: true, ...status };
  }

  @Post('mfa/setup')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async setupMfa(@GetUser() user: User) {
    const { qrCodeDataUrl, otpAuthUrl, manualEntryKey } =
      await this.mfaService.setupMfa(user);
    return { success: true, qrCodeDataUrl, otpAuthUrl, manualEntryKey };
  }

  @Post('mfa/confirm')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async confirmMfa(@GetUser() user: User, @Body() mfaConfirmationDto: MfaConfirmationDto) {
    const { code } = mfaConfirmationDto;
    const result = await this.mfaService.confirmMfa(user.id, code);
    return { success: true, ...result };
  }

  @Post('mfa/disable')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async disableMfa(@GetUser() user: User, @Body() mfaConfirmationDto: MfaConfirmationDto) {
    const result = await this.mfaService.disableMfa(user.id, mfaConfirmationDto.code);
    return { success: true, ...result };
  }

  @Post('mfa/verify')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async verifyMfa(
    @Body() mfaVerifyDto: MfaVerifyDto,
    @Res({ passthrough: true }) response: Response,
    @Ip() ip: string,
    @Req() request: Request,
  ) {
    const userAgent = request.headers['user-agent'];
    // This method will need to be added to AuthService
    const { accessToken, refreshToken, user } = await this.authService.verifyMfaAndLogin(
      mfaVerifyDto.tempSessionId,
      mfaVerifyDto.code,
      ip,
      userAgent,
    );
    
    this._setRefreshTokenCookie(response, refreshToken);
    this._setCsrfTokenCookie(response);

    return { success: true, accessToken, user };
  }

  // --- API Key Endpoints ---

  @Post('api-keys')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async createApiKey(
    @GetUser() user: User,
    @Body() createApiKeyDto: CreateApiKeyDto,
  ) {
    const { name, expiresAt } = createApiKeyDto;
    const { rawKey, apiKey } = await this.apiKeyService.createApiKey(
      user.id,
      name,
      expiresAt ? new Date(expiresAt) : undefined,
    );
    return { success: true, id: apiKey.id, key: rawKey }; // Return raw key ONCE
  }

  @Get('api-keys')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async listApiKeys(@GetUser() user: User) {
    const keys = await this.apiKeyService.listApiKeysForUser(user.id);
    return { success: true, keys };
  }

  @Delete('api-keys/:id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async revokeApiKey(@GetUser() user: User, @Param('id') keyId: string) {
    await this.apiKeyService.revokeApiKey(keyId, user.id);
    return { success: true, revoked: true };
  }

  // --- Password Reset Endpoints ---

  @Post('password-reset/request')
  @Throttle({ default: { limit: 5, ttl: 60_000 } }) // 5 requests per minute
  @HttpCode(HttpStatus.OK)
  async requestPasswordReset(
    @Body() requestPasswordResetDto: RequestPasswordResetDto,
  ) {
    await this.authService.requestPasswordReset(requestPasswordResetDto.email);
    // Always return success to prevent user enumeration
    return { success: true };
  }

  @Post('password-reset/confirm')
  @Throttle({ default: { limit: 5, ttl: 60_000 } }) // 5 requests per minute
  @HttpCode(HttpStatus.OK)
  async confirmPasswordReset(
    @Body() confirmPasswordResetDto: ConfirmPasswordResetDto,
  ) {
    const { token, newPassword } = confirmPasswordResetDto;
    await this.authService.confirmPasswordReset(token, newPassword);
    return { success: true };
  }
}