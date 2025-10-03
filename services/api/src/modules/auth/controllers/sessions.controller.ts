import {
  Controller,
  Get,
  Delete,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthService } from '../auth.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { GetUser } from '../decorators/get-user.decorator';
import type { User } from '@prisma/client';

@Controller('auth/sessions')
@UseGuards(JwtAuthGuard)
export class SessionsController {
  constructor(private readonly authService: AuthService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async listSessions(@GetUser() user: User) {
    // This method will need to be added to AuthService
    const sessions = await this.authService.listUserSessions(user.id);
    return { success: true, sessions };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async revokeSession(@GetUser() user: User, @Param('id') sessionId: string) {
    // This method will need to be added to AuthService
    await this.authService.revokeUserSession(user.id, sessionId);
    return { success: true, revoked: true };
  }
}