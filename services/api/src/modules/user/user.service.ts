import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { User, Prisma } from '@prisma/client';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import * as argon2 from 'argon2';

export const SAFE_USER_SELECT = {
  id: true,
  email: true,
  emailVerified: true,
  firstName: true,
  lastName: true,
  isSuspended: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{ select: typeof SAFE_USER_SELECT }>;

@Injectable()
export class UserService {
  constructor(private prisma: PrismaService) {}

  toPublicUser<T extends { passwordHash?: string | null }>(
    user: T,
  ): Omit<T, 'passwordHash'> {
    const { passwordHash: _omitted, ...safe } = user;
    return safe;
  }

  async create(
    createUserDto: CreateUserDto & { orgRole?: 'OWNER' | 'ADMIN' | 'MEMBER' | 'BILLING' },
  ): Promise<User> {
    const passwordHash = await argon2.hash(createUserDto.password);

    const { firstName, lastName, organizationId, orgRole } = createUserDto;
    const email = createUserDto.email.trim().toLowerCase();

    return this.prisma.$transaction(async (prisma) => {
      const user = await prisma.user.create({
        data: {
          email,
          firstName,
          lastName,
          passwordHash,
        },
      });

      await prisma.organizationMembership.create({
        data: {
          organizationId,
          userId: user.id,
          role: orgRole || 'MEMBER',
        },
      });

      return user;
    });
  }

  async findAll(): Promise<PublicUser[]> {
    return this.prisma.user.findMany({
      select: SAFE_USER_SELECT,
    });
  }

  async findOne(
    userWhereUniqueInput: Prisma.UserWhereUniqueInput,
    include?: Prisma.UserInclude,
  ): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: userWhereUniqueInput,
      include,
    });
  }

  async update(
    id: string,
    updateUserDto: UpdateUserDto,
    options?: { requireCurrentPassword?: boolean },
  ): Promise<User> {
    const data: Prisma.UserUpdateInput = {};
    if (updateUserDto.email !== undefined) {
      data.email = updateUserDto.email.trim().toLowerCase();
    }
    if (updateUserDto.firstName !== undefined) data.firstName = updateUserDto.firstName;
    if (updateUserDto.lastName !== undefined) data.lastName = updateUserDto.lastName;
    if (updateUserDto.password) {
      if (options?.requireCurrentPassword) {
        const existingUser = await this.prisma.user.findUnique({ where: { id } });
        if (!existingUser) {
          throw new NotFoundException('User not found.');
        }
        const matches =
          Boolean(updateUserDto.currentPassword) &&
          Boolean(existingUser.passwordHash) &&
          (await argon2.verify(
            existingUser.passwordHash as string,
            updateUserDto.currentPassword as string,
          ));
        if (!matches) {
          throw new UnauthorizedException(
            'Current password is required and must be correct.',
          );
        }
      }
      data.passwordHash = await argon2.hash(updateUserDto.password);
    }

    if (updateUserDto.password && typeof this.prisma.$transaction === 'function') {
      return this.prisma.$transaction(async (tx) => {
        const updated = await tx.user.update({
          where: { id },
          data,
        });
        if (tx.session?.updateMany) {
          await tx.session.updateMany({
            where: { userId: id },
            data: { isValid: false },
          });
        }
        if (tx.refreshToken?.updateMany) {
          await tx.refreshToken.updateMany({
            where: { userId: id },
            data: { revoked: true },
          });
        }
        return updated;
      });
    }

    return this.prisma.user.update({
      where: { id },
      data,
    });
  }

  async remove(id: string): Promise<User> {
    return this.prisma.user.delete({
      where: { id },
    });
  }
}
