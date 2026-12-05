import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserService } from '../../user/user.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { loadJwtPublicKey } from '../jwt-keys.util';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly configService: ConfigService,
    private readonly userService: UserService,
    @Optional() private readonly prisma?: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: loadJwtPublicKey(configService),
      algorithms: [configService.get<string>('JWT_ALGORITHM', 'RS256') as any],
    });
  }

  async validate(payload: { sub: string; sid?: string }) {
    const user = await this.userService.findOne(
      { id: payload.sub },
      { roles: { include: { role: true } } },
    );

    if (!user) {
      throw new UnauthorizedException('User not found.');
    }
    if (user.isSuspended) {
      throw new UnauthorizedException('Account is suspended.');
    }

    if (payload.sid && this.prisma?.session?.findUnique) {
      const session = await this.prisma.session.findUnique({
        where: { id: payload.sid },
        select: { id: true, userId: true, isValid: true },
      });
      if (!session || session.userId !== user.id || !session.isValid) {
        throw new UnauthorizedException('Session has been revoked.');
      }
    }

    return user;
  }
}
