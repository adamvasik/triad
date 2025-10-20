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
import { Throttle } from 'nestjs-throttler';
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
  @HttpCode(HttpStatus.CREATED)
  async signup(@Body() signUpDto: SignUpDto) {
    const { email, password, firstName, lastName } = signUpDto;

    // In a multi-tenant app, org creation logic might be more complex.
    // For now, create a simple organization for the new user.
    const organization = await this.prisma.organization.create({
      data: {
        name: `${firstName || email}'s Organization`,
      },
    });

    const { user, verificationSent } = await this.authService.register({
      email,
      password,
      firstName,
      lastName,
      organizationId: organization.id,
    });

    return {
      success: true,
      userId: user.id,
      verificationSent,
    };
  }

  @Post('login')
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
    const csrfTokenFromHeader = request.headers['x-csrf-token'];

    if (!oldRefreshToken) {
      throw new UnauthorizedException('Refresh token not found.');
    }
    if (!csrfTokenFromCookie || !csrfTokenFromHeader || csrfTokenFromCookie !== csrfTokenFromHeader) {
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
    // The GetUser decorator extracts the user object from the validated JWT payload.
    // We can add more logic here to omit sensitive fields if necessary.
    // For now, we return the user object as is.
    // Sensitive data like password hash is already excluded by Prisma select statements in the service.
    return {
      success: true,
      user,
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
    const csrfTokenFromHeader = request.headers['x-csrf-token'];

    // CSRF protection is important on logout to prevent malicious sites
    // from logging a user out without their consent.
    if (!csrfToken || !csrfTokenFromHeader || csrfToken !== csrfTokenFromHeader) {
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

  // --- Cookie & CSRF Helper Methods ---

  private _getRefreshTokenCookieOptions() {
    const isProduction = this.configService.get('NODE_ENV') === 'production';
    return {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax' as const,
      path: '/auth/refresh',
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

  @Post('mfa/setup')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async setupMfa(@GetUser() user: User) {
    const { qrCodeDataUrl, otpAuthUrl } = await this.mfaService.setupMfa(user);
    return { success: true, qrCodeDataUrl, otpAuthUrl };
  }

  @Post('mfa/confirm')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async confirmMfa(@GetUser() user: User, @Body() mfaConfirmationDto: MfaConfirmationDto) {
    const { code } = mfaConfirmationDto;
    const result = await this.mfaService.confirmMfa(user.id, code);
    return { success: true, ...result };
  }

  @Post('mfa/verify')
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
  @Throttle(5, 60000) // 5 requests per minute
  @HttpCode(HttpStatus.OK)
  async requestPasswordReset(
    @Body() requestPasswordResetDto: RequestPasswordResetDto,
  ) {
    await this.authService.requestPasswordReset(requestPasswordResetDto.email);
    // Always return success to prevent user enumeration
    return { success: true };
  }

  @Post('password-reset/confirm')
  @Throttle(5, 60000) // 5 requests per minute
  @HttpCode(HttpStatus.OK)
  async confirmPasswordReset(
    @Body() confirmPasswordResetDto: ConfirmPasswordResetDto,
  ) {
    const { token, newPassword } = confirmPasswordResetDto;
    await this.authService.confirmPasswordReset(token, newPassword);
    return { success: true };
  }
}