import { Test } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';

describe('UsersService', () => {
  let service: UsersService;
  const prismaMock = {
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaService, useValue: prismaMock }],
    }).compile();
    service = module.get(UsersService);
  });

  const row = (over: Partial<Record<string, unknown>> = {}) => ({
    id: 'u1',
    identifier: 'admin/root',
    fullName: 'Admin',
    role: 'admin',
    phoneNumber: null,
    schoolId: null,
    gradeLevel: null,
    xpPoints: 0,
    passwordHash: 'hash',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...over,
  });

  describe('findById', () => {
    it('returns the user DTO (sans passwordHash)', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce(row());
      const dto = await service.findById('u1');
      expect(dto.identifier).toBe('admin/root');
      expect(dto).not.toHaveProperty('passwordHash');
    });

    it('throws when user missing', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce(null);
      await expect(service.findById('nope')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('findAll', () => {
    it('lists all users sorted by createdAt asc', async () => {
      prismaMock.user.findMany.mockResolvedValueOnce([row(), row({ id: 'u2', identifier: 'teacher/moussa' })]);
      const list = await service.findAll();
      expect(prismaMock.user.findMany).toHaveBeenCalledWith({ orderBy: { createdAt: 'asc' } });
      expect(list).toHaveLength(2);
      expect(list[0]).not.toHaveProperty('passwordHash');
    });

    it('filters by schoolId when provided', async () => {
      prismaMock.user.findMany.mockResolvedValueOnce([]);
      await service.findAll({ schoolId: 'school-1' });
      expect(prismaMock.user.findMany).toHaveBeenCalledWith({
        where: { schoolId: 'school-1' },
        orderBy: { createdAt: 'asc' },
      });
    });

    it('filters by role when provided', async () => {
      prismaMock.user.findMany.mockResolvedValueOnce([]);
      await service.findAll({ role: 'teacher' });
      expect(prismaMock.user.findMany).toHaveBeenCalledWith({
        where: { role: 'teacher' },
        orderBy: { createdAt: 'asc' },
      });
    });
  });

  describe('create', () => {
    it('hashes the password and creates the user', async () => {
      prismaMock.user.create.mockResolvedValueOnce(row({ identifier: 'teacher/moussa', role: 'teacher' }));
      const dto = await service.create({
        identifier: 'teacher/moussa',
        fullName: 'Moussa N.',
        password: 'Secret123!',
        role: 'teacher',
      });
      const call = prismaMock.user.create.mock.calls[0][0];
      expect(call.data.identifier).toBe('teacher/moussa');
      expect(call.data.role).toBe('teacher');
      expect(call.data.passwordHash).toBeDefined();
      expect(call.data.passwordHash).not.toBe('Secret123!');
      expect(await argon2.verify(call.data.passwordHash, 'Secret123!')).toBe(true);
      expect(dto).not.toHaveProperty('passwordHash');
      expect(dto.identifier).toBe('teacher/moussa');
    });

    it('passes optional fields through', async () => {
      prismaMock.user.create.mockResolvedValueOnce(row({ schoolId: 's1', gradeLevel: '3eme' }));
      await service.create({
        identifier: 'student/ali',
        fullName: 'Ali',
        password: 'pw',
        role: 'student',
        schoolId: 's1',
        gradeLevel: '3eme',
      });
      const call = prismaMock.user.create.mock.calls[0][0];
      expect(call.data.schoolId).toBe('s1');
      expect(call.data.gradeLevel).toBe('3eme');
    });

    it('throws ConflictException on duplicate identifier (P2002)', async () => {
      prismaMock.user.create.mockRejectedValueOnce(
        Object.assign(new Error('unique'), { code: 'P2002' }),
      );
      await expect(
        service.create({
          identifier: 'admin/root',
          fullName: 'Dupe',
          password: 'pw',
          role: 'admin',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('findAllScoped', () => {
    it('sysadmin sees everything (filters as-is)', async () => {
      prismaMock.user.findMany.mockResolvedValueOnce([row()]);
      await service.findAllScoped({ role: 'sysadmin' }, { role: 'teacher' });
      expect(prismaMock.user.findMany).toHaveBeenCalledWith({
        where: { role: 'teacher' },
        orderBy: { createdAt: 'asc' },
      });
    });

    it('school admin is forced to their own schoolId regardless of query', async () => {
      prismaMock.user.findMany.mockResolvedValueOnce([]);
      await service.findAllScoped(
        { role: 'admin', schoolId: 'school-A' },
        { schoolId: 'school-B' },
      );
      expect(prismaMock.user.findMany).toHaveBeenCalledWith({
        where: { schoolId: 'school-A' },
        orderBy: { createdAt: 'asc' },
      });
    });

    it('teacher is forced to their own schoolId', async () => {
      prismaMock.user.findMany.mockResolvedValueOnce([]);
      await service.findAllScoped(
        { role: 'teacher', schoolId: 'school-A' },
        { role: 'student' },
      );
      expect(prismaMock.user.findMany).toHaveBeenCalledWith({
        where: { schoolId: 'school-A', role: 'student' },
        orderBy: { createdAt: 'asc' },
      });
    });
  });

  describe('createScoped', () => {
    it('sysadmin can create any role with any schoolId', async () => {
      prismaMock.user.create.mockResolvedValueOnce(row({ role: 'admin', schoolId: 'school-X' }));
      await service.createScoped(
        { role: 'sysadmin' },
        {
          identifier: 'school-x/proviseur',
          fullName: 'Le Proviseur',
          password: 'secret123',
          role: 'admin',
          schoolId: 'school-X',
        },
      );
      const call = prismaMock.user.create.mock.calls[0][0];
      expect(call.data.role).toBe('admin');
      expect(call.data.schoolId).toBe('school-X');
    });

    it('school admin can only create teacher/student in their own school', async () => {
      prismaMock.user.create.mockResolvedValueOnce(row({ role: 'teacher', schoolId: 'school-A' }));
      await service.createScoped(
        { role: 'admin', schoolId: 'school-A' },
        {
          identifier: 'school-a/diallo',
          fullName: 'Diallo',
          password: 'secret123',
          role: 'teacher',
          schoolId: 'school-Z', // attempt to override
        },
      );
      const call = prismaMock.user.create.mock.calls[0][0];
      expect(call.data.schoolId).toBe('school-A'); // forced
    });

    it('school admin cannot create another admin or sysadmin', async () => {
      await expect(
        service.createScoped(
          { role: 'admin', schoolId: 'school-A' },
          {
            identifier: 'x/y',
            fullName: 'Z',
            password: 'secret123',
            role: 'admin',
          },
        ),
      ).rejects.toThrow(/forbidden role/i);
    });
  });

  describe('bulkImport', () => {
    it('creates many users in one go', async () => {
      prismaMock.user.create
        .mockResolvedValueOnce(row({ id: 'u1', identifier: 'x/a', role: 'student' }))
        .mockResolvedValueOnce(row({ id: 'u2', identifier: 'x/b', role: 'student' }));
      const result = await service.bulkImport(
        { role: 'sysadmin' },
        [
          { identifier: 'x/a', fullName: 'Aïssa', role: 'student', schoolId: 'school-X' },
          { identifier: 'x/b', fullName: 'Bilal', role: 'student', schoolId: 'school-X' },
        ],
      );
      expect(result.created).toHaveLength(2);
      expect(result.failed).toHaveLength(0);
      expect(result.created[0].generatedPassword).toMatch(/.{8,}/);
    });

    it('reports per-row failures (e.g. duplicate identifier) without aborting batch', async () => {
      prismaMock.user.create
        .mockRejectedValueOnce(Object.assign(new Error('unique'), { code: 'P2002' }))
        .mockResolvedValueOnce(row({ id: 'u2', identifier: 'x/b', role: 'student' }));
      const result = await service.bulkImport(
        { role: 'sysadmin' },
        [
          { identifier: 'x/a', fullName: 'A', role: 'student', schoolId: 'school-X' },
          { identifier: 'x/b', fullName: 'B', role: 'student', schoolId: 'school-X' },
        ],
      );
      expect(result.created).toHaveLength(1);
      expect(result.failed).toHaveLength(1);
      expect(result.failed[0].identifier).toBe('x/a');
      expect(result.failed[0].reason).toMatch(/exists|conflict/i);
    });

    it('school admin bulk import forces schoolId to their own school', async () => {
      prismaMock.user.create.mockResolvedValueOnce(row({ id: 'u1', identifier: 'x/a' }));
      await service.bulkImport(
        { role: 'admin', schoolId: 'school-A' },
        [{ identifier: 'x/a', fullName: 'A', role: 'student', schoolId: 'school-Z' }],
      );
      const call = prismaMock.user.create.mock.calls[0][0];
      expect(call.data.schoolId).toBe('school-A');
    });
  });

  describe('resetPassword', () => {
    it('hashes the new password and updates the user', async () => {
      prismaMock.user.update.mockResolvedValueOnce(row());
      const result = await service.resetPassword('u1', 'NewSecret99!');
      const call = prismaMock.user.update.mock.calls[0][0];
      expect(call.where).toEqual({ id: 'u1' });
      expect(await argon2.verify(call.data.passwordHash, 'NewSecret99!')).toBe(true);
      expect(result.newPassword).toBe('NewSecret99!');
    });

    it('generates a random password when none provided', async () => {
      prismaMock.user.update.mockResolvedValueOnce(row());
      const result = await service.resetPassword('u1');
      expect(result.newPassword).toMatch(/.{10,}/);
      const call = prismaMock.user.update.mock.calls[0][0];
      expect(await argon2.verify(call.data.passwordHash, result.newPassword)).toBe(true);
    });

    it('throws NotFoundException when user missing (P2025)', async () => {
      prismaMock.user.update.mockRejectedValueOnce(
        Object.assign(new Error('gone'), { code: 'P2025' }),
      );
      await expect(service.resetPassword('ghost')).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
