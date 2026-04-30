import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import type { Prisma, Role as PrismaRole } from '@prisma/client';
import type { CreateUserDto, UserDto } from '@senlabvisa/shared-types';
import { PrismaService } from '../prisma/prisma.service';

export interface Caller {
  role: string;
  schoolId?: string;
}

export interface BulkImportResult {
  created: Array<{ id: string; identifier: string; generatedPassword: string }>;
  failed: Array<{ identifier: string; reason: string }>;
}

type UserRow = {
  id: string;
  identifier: string;
  fullName: string;
  role: string;
  phoneNumber: string | null;
  schoolId: string | null;
  gradeLevel: string | null;
  xpPoints: number;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return this.toDto(user);
  }

  async findAll(filters: { schoolId?: string; role?: string } = {}): Promise<UserDto[]> {
    const where: Prisma.UserWhereInput = {};
    if (filters.schoolId) where.schoolId = filters.schoolId;
    if (filters.role) where.role = filters.role as PrismaRole;

    const args: Prisma.UserFindManyArgs = {
      orderBy: { createdAt: 'asc' },
    };
    if (Object.keys(where).length > 0) args.where = where;

    const users = await this.prisma.user.findMany(args);
    return users.map((u) => this.toDto(u));
  }

  async create(input: CreateUserDto): Promise<UserDto> {
    const passwordHash = await argon2.hash(input.password);
    try {
      const user = await this.prisma.user.create({
        data: {
          identifier: input.identifier,
          fullName: input.fullName,
          role: input.role as PrismaRole,
          passwordHash,
          ...(input.phoneNumber !== undefined ? { phoneNumber: input.phoneNumber } : {}),
          ...(input.schoolId !== undefined ? { schoolId: input.schoolId } : {}),
          ...(input.gradeLevel !== undefined ? { gradeLevel: input.gradeLevel } : {}),
        },
      });
      return this.toDto(user);
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        throw new ConflictException('Identifier already taken');
      }
      throw err;
    }
  }

  async findAllScoped(caller: Caller, filters: { schoolId?: string; role?: string } = {}): Promise<UserDto[]> {
    const effective: { schoolId?: string; role?: string } = { ...filters };
    if (caller.role !== 'sysadmin') {
      if (!caller.schoolId) {
        throw new ForbiddenException('User has no school scope');
      }
      effective.schoolId = caller.schoolId;
    }
    return this.findAll(effective);
  }

  async createScoped(caller: Caller, input: CreateUserDto): Promise<UserDto> {
    const effective: CreateUserDto = { ...input };
    if (caller.role === 'sysadmin') {
      // sysadmin: tout est permis
    } else if (caller.role === 'admin') {
      if (input.role === 'admin' || input.role === 'sysadmin') {
        throw new ForbiddenException('forbidden role for school admin');
      }
      if (!caller.schoolId) {
        throw new ForbiddenException('Caller has no schoolId');
      }
      effective.schoolId = caller.schoolId;
    } else {
      throw new ForbiddenException('Insufficient role');
    }
    return this.create(effective);
  }

  async bulkImport(
    caller: Caller,
    rows: Array<Omit<CreateUserDto, 'password'> & { password?: string }>,
  ): Promise<BulkImportResult> {
    const result: BulkImportResult = { created: [], failed: [] };
    for (const row of rows) {
      const generatedPassword = generatePassword();
      const password = row.password && row.password.length >= 6 ? row.password : generatedPassword;
      const input: CreateUserDto = { ...row, password };
      try {
        const created = await this.createScoped(caller, input);
        result.created.push({
          id: created.id,
          identifier: created.identifier,
          generatedPassword: password,
        });
      } catch (err) {
        const reason =
          err instanceof ConflictException
            ? 'identifier already exists (conflict)'
            : err instanceof ForbiddenException
              ? 'forbidden'
              : err instanceof Error
                ? err.message
                : 'unknown error';
        result.failed.push({ identifier: row.identifier, reason });
      }
    }
    return result;
  }

  async resetPassword(id: string, newPassword?: string): Promise<{ newPassword: string }> {
    const password = newPassword ?? generatePassword();
    const passwordHash = await argon2.hash(password);
    try {
      await this.prisma.user.update({
        where: { id },
        data: { passwordHash },
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2025') {
        throw new NotFoundException('User not found');
      }
      throw err;
    }
    return { newPassword: password };
  }

  private toDto(u: UserRow): UserDto {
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

function generatePassword(): string {
  return randomBytes(9).toString('base64url');
}
