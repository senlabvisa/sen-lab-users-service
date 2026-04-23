import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';

describe('UsersService', () => {
  let service: UsersService;
  const prismaMock = { user: { findUnique: jest.fn(), findMany: jest.fn() } };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaService, useValue: prismaMock }],
    }).compile();
    service = module.get(UsersService);
  });

  it('returns the user DTO', async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce({
      id: 'u1', identifier: 'admin', fullName: 'Admin', role: 'admin',
      phoneNumber: null, schoolId: null, gradeLevel: null, xpPoints: 0,
      passwordHash: 'x', createdAt: new Date(), updatedAt: new Date(),
    });
    const dto = await service.findById('u1');
    expect(dto.identifier).toBe('admin');
    expect(dto).not.toHaveProperty('passwordHash');
  });

  it('throws when user missing', async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce(null);
    await expect(service.findById('nope')).rejects.toBeInstanceOf(NotFoundException);
  });
});
