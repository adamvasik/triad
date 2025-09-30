import { Controller, Post, Body, UseGuards, Request } from '@nestjs/common';
import { AuthService } from './auth.service';
import { CreateUserDto } from '../user/dto/create-user.dto';
import { LocalAuthGuard } from './guards/local-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole } from '@prisma/client';

@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private prisma: PrismaService,
  ) {}

  @UseGuards(LocalAuthGuard)
  @Post('login')
  async login(@Request() req) {
    return this.authService.login(req.user);
  }

  @Post('register')
  async register(@Body() createUserDto: CreateUserDto) {
    const { email, password, firstName, lastName } = createUserDto;

    // Create an organization for the new user
    const organization = await this.prisma.organization.create({
      data: {
        name: `${firstName}'s Organization`,
      },
    });

    // Create the user and assign them as the organization's owner
    const user = await this.authService.register({
      email,
      passwordHash: password, // The service will hash this
      firstName,
      lastName,
      role: UserRole.OWNER,
      organization: {
        connect: {
          id: organization.id,
        },
      },
    });

    // Return the newly created user and organization
    return { user, organization };
  }
}