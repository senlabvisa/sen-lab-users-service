import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { UserDto } from '@senlabvisa/shared-types';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return this.toDto(user);
  }

  async findAll(): Promise<UserDto[]> {
    const users = await this.prisma.user.findMany({ orderBy: { createdAt: 'asc' } });
    return users.map((u) => this.toDto(u));
  }

  private toDto(u: {
    id: string; identifier: string; fullName: string; role: string;
    phoneNumber: string | null; schoolId: string | null; gradeLevel: string | null;
    xpPoints: number; createdAt: Date; updatedAt: Date;
  }): UserDto {
    return {
      id: u.id,
      identifier: u.identifier,
      fullName: u.fullName,
      role: u.role as UserDto['role'],
      ...(u.phoneNumber !== null ? { phoneNumber: u.phoneNumber } : {}),
      ...(u.schoolId !== null ? { schoolId: u.schoolId } : {}),
      ...(u.gradeLevel !== null ? { gradeLevel: u.gradeLevel } : {}),
      xpPoints: u.xpPoints,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
    };
  }
}
