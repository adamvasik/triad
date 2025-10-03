import {
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthService } from '../auth.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { UserRole } from '../../../common/enums/user-role.enum';

@Controller('admin/users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminController {
  constructor(private readonly authService: AuthService) {}

  @Get(':id/sessions')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async listUserSessions(@Param('id') userId: string) {
    const sessions = await this.authService.listUserSessions(userId);
    return { success: true, sessions };
  }

  @Post(':id/revoke-all')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async revokeAllUserSessions(@Param('id') userId: string) {
    await this.authService.revokeAllUserSessions(userId);
    return { success: true, revoked: true };
  }
}