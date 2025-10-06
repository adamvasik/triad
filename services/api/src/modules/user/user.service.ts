import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { User, Prisma } from '@prisma/client';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import * as argon2 from 'argon2';

@Injectable()
export class UserService {
  constructor(private prisma: PrismaService) {}

  async create(createUserDto: CreateUserDto): Promise<User> {
    const passwordHash = await argon2.hash(createUserDto.password);
    
    // Prisma's create method expects the relations to be structured in a certain way.
    // We connect to an existing organization using its ID.
    const { password, organizationId, ...rest } = createUserDto;

    return this.prisma.$transaction(async (prisma) => {
      const user = await prisma.user.create({
        data: {
          ...rest,
          passwordHash,
        },
      });

      await prisma.organizationMembership.create({
        data: {
          organizationId,
          userId: user.id,
          role: 'MEMBER',
        },
      });

      return user;
    });
  }

  async findAll(): Promise<User[]> {
    return this.prisma.user.findMany();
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

  async update(id: string, updateUserDto: UpdateUserDto): Promise<User> {
    const data: Prisma.UserUpdateInput = { ...updateUserDto };
    if (updateUserDto.password) {
      data.passwordHash = await argon2.hash(updateUserDto.password);
      delete (data as Partial<UpdateUserDto>).password;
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