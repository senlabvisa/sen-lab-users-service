import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuthGuard } from '@nestjs/passport';
import request from 'supertest';
import { UsersModule } from '../src/users/users.module';
import { UsersService } from '../src/users/users.service';
import { PrismaService } from '../src/prisma/prisma.service';

class FakeAuthGuard {
  constructor(private readonly role: string, private readonly schoolId?: string) {}
  canActivate(ctx: any) {
    const req = ctx.switchToHttp().getRequest();
    req.user = {
      userId: '00000000-0000-4000-8000-000000000000',
      role: this.role,
      ...(this.schoolId ? { schoolId: this.schoolId } : {}),
    };
    return true;
  }
}

const UUID = '11111111-1111-4111-9111-111111111111';
const SAMPLE_USER = {
  id: UUID,
  identifier: 'teacher/moussa',
  fullName: 'Moussa N.',
  role: 'teacher' as const,
  xpPoints: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

async function buildApp(
  role: 'sysadmin' | 'admin' | 'teacher' | 'student',
  opts: { schoolId?: string } = {},
) {
  const moduleRef = await Test.createTestingModule({ imports: [UsersModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(UsersService)
    .useValue({
      findById: jest.fn().mockResolvedValue(SAMPLE_USER),
      findAll: jest.fn().mockResolvedValue([SAMPLE_USER]),
      findAllScoped: jest.fn().mockResolvedValue([SAMPLE_USER]),
      create: jest.fn().mockResolvedValue(SAMPLE_USER),
      createScoped: jest.fn().mockResolvedValue(SAMPLE_USER),
      bulkImport: jest.fn().mockResolvedValue({
        created: [
          { id: UUID, identifier: 'school-x/a', generatedPassword: 'gen1' },
          {
            id: '22222222-2222-4222-a222-222222222222',
            identifier: 'school-x/b',
            generatedPassword: 'gen2',
          },
        ],
        failed: [],
      }),
      resetPassword: jest.fn().mockResolvedValue({ newPassword: 'Generated123' }),
    })
    .overrideGuard(AuthGuard('jwt'))
    .useValue(new FakeAuthGuard(role, opts.schoolId))
    .compile();

  const app: INestApplication = moduleRef.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  return app;
}

describe('Users HTTP (e2e)', () => {
  let app: INestApplication;
  afterEach(async () => { if (app) await app.close(); });

  it('GET /users/me — authenticated returns user DTO', async () => {
    app = await buildApp('student');
    await request(app.getHttpServer()).get('/users/me').expect(200);
  });

  it('GET /users — admin succeeds', async () => {
    app = await buildApp('admin');
    await request(app.getHttpServer()).get('/users').expect(200).expect([SAMPLE_USER]);
  });

  it('GET /users — teacher allowed (needed for class rosters/dashboards)', async () => {
    app = await buildApp('teacher');
    await request(app.getHttpServer()).get('/users').expect(200);
  });

  it('GET /users — student forbidden', async () => {
    app = await buildApp('student');
    await request(app.getHttpServer()).get('/users').expect(403);
  });

  it('GET /users?role=teacher — query passes filter', async () => {
    app = await buildApp('admin');
    await request(app.getHttpServer()).get('/users?role=teacher').expect(200);
  });

  it('GET /users?role=bogus — validation rejects', async () => {
    app = await buildApp('admin');
    await request(app.getHttpServer()).get('/users?role=bogus').expect(400);
  });

  it('POST /users — admin creates user', async () => {
    app = await buildApp('admin');
    await request(app.getHttpServer())
      .post('/users')
      .send({
        identifier: 'teacher/moussa',
        fullName: 'Moussa N.',
        password: 'Secret123',
        role: 'teacher',
      })
      .expect(201);
  });

  it('POST /users — teacher forbidden', async () => {
    app = await buildApp('teacher');
    await request(app.getHttpServer())
      .post('/users')
      .send({
        identifier: 'x/y',
        fullName: 'Someone',
        password: 'pass12',
        role: 'student',
      })
      .expect(403);
  });

  it('POST /users — validation rejects short password', async () => {
    app = await buildApp('admin');
    await request(app.getHttpServer())
      .post('/users')
      .send({
        identifier: 'x/y',
        fullName: 'Someone',
        password: 'abc',
        role: 'student',
      })
      .expect(400);
  });

  it('PATCH /users/:id/password — admin resets (returns newPassword)', async () => {
    app = await buildApp('admin');
    const res = await request(app.getHttpServer())
      .patch(`/users/${UUID}/password`)
      .send({})
      .expect(200);
    expect(res.body.newPassword).toBe('Generated123');
  });

  it('PATCH /users/:id/password — teacher forbidden', async () => {
    app = await buildApp('teacher');
    await request(app.getHttpServer())
      .patch(`/users/${UUID}/password`)
      .send({ newPassword: 'Whatever123' })
      .expect(403);
  });

  it('PATCH /users/:id/password — invalid UUID rejected (400)', async () => {
    app = await buildApp('admin');
    await request(app.getHttpServer())
      .patch('/users/not-a-uuid/password')
      .send({})
      .expect(400);
  });

  it('GET /users — sysadmin succeeds', async () => {
    app = await buildApp('sysadmin');
    await request(app.getHttpServer()).get('/users').expect(200);
  });

  it('POST /users — sysadmin can create an admin (school_admin)', async () => {
    app = await buildApp('sysadmin');
    await request(app.getHttpServer())
      .post('/users')
      .send({
        identifier: 'lycee-x/proviseur',
        fullName: 'Proviseur',
        password: 'Secret123',
        role: 'admin',
        schoolId: '11111111-1111-4111-9111-111111111111',
      })
      .expect(201);
  });

  it('POST /users/bulk — sysadmin imports rows', async () => {
    app = await buildApp('sysadmin');
    const res = await request(app.getHttpServer())
      .post('/users/bulk')
      .send({
        rows: [
          { identifier: 'school-x/a', fullName: 'A Étudiant', role: 'student' },
          { identifier: 'school-x/b', fullName: 'B Étudiant', role: 'student' },
        ],
      })
      .expect(201);
    expect(res.body.created).toHaveLength(2);
    expect(res.body.created[0].generatedPassword).toBeDefined();
  });

  it('POST /users/bulk — admin (school_admin) imports rows', async () => {
    app = await buildApp('admin', { schoolId: '11111111-1111-4111-9111-111111111111' });
    await request(app.getHttpServer())
      .post('/users/bulk')
      .send({
        rows: [{ identifier: 'school-a/student1', fullName: 'Élève 1', role: 'student' }],
      })
      .expect(201);
  });

  it('POST /users/bulk — teacher forbidden', async () => {
    app = await buildApp('teacher');
    await request(app.getHttpServer())
      .post('/users/bulk')
      .send({ rows: [{ identifier: 'x/y', fullName: 'Z', role: 'student' }] })
      .expect(403);
  });

  it('POST /users/bulk — empty rows rejected (validation)', async () => {
    app = await buildApp('sysadmin');
    await request(app.getHttpServer()).post('/users/bulk').send({ rows: [] }).expect(400);
  });
});
