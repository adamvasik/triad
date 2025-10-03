import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserService } from '../../user/user.service';
import * as fs from 'fs';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly configService: ConfigService,
    private readonly userService: UserService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: fs.readFileSync(configService.get<string>('JWT_PUBLIC_KEY_PATH') as string, 'utf8'),
      algorithms: [configService.get<string>('JWT_ALGORITHM', 'RS256') as any],
    });
  }

  async validate(payload: { sub: string; sid: string }) {
    const user = await this.userService.findOne(
      { id: payload.sub },
      { roles: { include: { role: true } } },
    );

    if (!user) {
      throw new UnauthorizedException('User not found.');
    }
    // Attach the full user object to the request
    return user;
  }
}