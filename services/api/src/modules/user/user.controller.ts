import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../../common/enums/user-role.enum';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  private isGlobalAdmin(req: any): boolean {
    return Boolean(
      req.user?.roles?.some((r: any) => r?.role?.name === UserRole.ADMIN),
    );
  }

  @Post()
  @Roles(UserRole.ADMIN)
  async create(@Body() createUserDto: CreateUserDto) {
    const user = await this.userService.create(createUserDto);
    return this.userService.toPublicUser(user);
  }

  @Get()
  @Roles(UserRole.ADMIN)
  findAll() {
    return this.userService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    if (!this.isGlobalAdmin(req) && req.user?.id !== id) {
      throw new ForbiddenException('You can only access your own account.');
    }
    const user = await this.userService.findOne({ id });
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    return this.userService.toPublicUser(user);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @Req() req: any,
  ) {
    const isAdmin = this.isGlobalAdmin(req);
    if (!isAdmin && req.user?.id !== id) {
      throw new ForbiddenException('You can only modify your own account.');
    }
    if (!isAdmin && updateUserDto.email !== undefined) {
      throw new ForbiddenException(
        'Email address cannot be changed directly without verification.',
      );
    }
    const user = await this.userService.update(id, updateUserDto, {
      requireCurrentPassword: !isAdmin,
    });
    return this.userService.toPublicUser(user);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  async remove(@Param('id') id: string) {
    const user = await this.userService.remove(id);
    return this.userService.toPublicUser(user);
  }
}
