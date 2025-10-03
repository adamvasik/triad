import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { UserModule } from '../user/user.module';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LocalStrategy } from './strategies/local.strategy';
import { JwtStrategy } from './strategies/jwt.strategy';
import { PrismaModule } from '../../prisma/prisma.module';
import { TokensService } from './services/tokens.service';
import { MfaService } from './services/mfa.service';
import { ApiKeyService } from './services/apiKey.service';
import { SessionsController } from './controllers/sessions.controller';
import { AdminController } from './controllers/admin.controller';

import * as fs from 'fs';

@Module({
  imports: [
    UserModule,
    PassportModule,
    PrismaModule,
    ConfigModule, // Ensure ConfigModule is imported
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => {
        const privateKeyPath = configService.get<string>('JWT_PRIVATE_KEY_PATH');
        if (!privateKeyPath) {
          throw new Error('JWT_PRIVATE_KEY_PATH must be configured');
        }
        const privateKey = fs.readFileSync(privateKeyPath, 'utf8');

        return {
          privateKey,
          publicKey: fs.readFileSync(configService.get<string>('JWT_PUBLIC_KEY_PATH') as string, 'utf8'),
          signOptions: {
            expiresIn: configService.get<string>('ACCESS_TOKEN_TTL', '15m'),
            algorithm: configService.get('JWT_ALGORITHM', 'RS256'),
          },
        };
      },
      inject: [ConfigService],
    }),
  ],
  providers: [AuthService, JwtStrategy, TokensService, MfaService, ApiKeyService],
  controllers: [AuthController, SessionsController, AdminController],
  exports: [AuthService, TokensService, MfaService, ApiKeyService],
})
export class AuthModule {}