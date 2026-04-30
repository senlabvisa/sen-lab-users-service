import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const DEMO_SCHOOL_ID = '11111111-1111-4111-9111-111111111111';
const DEMO_SCHOOL_NAME = 'Lycée Limamou Laye';
const DEMO_SCHOOL_REGION = 'Dakar';

interface SeedUser {
  identifier: string;
  password: string;
  fullName: string;
  role: 'sysadmin' | 'admin' | 'teacher' | 'student';
  schoolId?: string;
  gradeLevel?: string;
}

const SEED_USERS: SeedUser[] = [
  // Existant : admin@root reste tel quel (compat).
  {
    identifier: process.env.SEED_ADMIN_IDENTIFIER ?? 'admin/root',
    password: process.env.SEED_ADMIN_PASSWORD ?? 'admin123',
    fullName: process.env.SEED_ADMIN_FULLNAME ?? 'Super Admin (legacy)',
    role: 'admin',
  },
  // Sysadmin global (gère le catalogue de TPs + crée les écoles).
  {
    identifier: 'sysadmin/root',
    password: 'sysadmin123',
    fullName: 'Sysadmin Sen Lab Visa',
    role: 'sysadmin',
  },
  // École de démo : Lycée Limamou Laye (Dakar)
  {
    identifier: 'lycee-limamou/proviseur',
    password: 'proviseur123',
    fullName: 'Proviseur Limamou Laye',
    role: 'admin',
    schoolId: '__demo_school__',
  },
  {
    identifier: 'lycee-limamou/diallo',
    password: 'diallo123',
    fullName: 'M. Diallo (Physique-Chimie)',
    role: 'teacher',
    schoolId: '__demo_school__',
  },
  {
    identifier: 'lycee-limamou/moussa',
    password: 'moussa123',
    fullName: 'Moussa Diop',
    role: 'student',
    schoolId: '__demo_school__',
    gradeLevel: '3eme',
  },
  {
    identifier: 'lycee-limamou/fatou',
    password: 'fatou123',
    fullName: 'Fatou Sall',
    role: 'student',
    schoolId: '__demo_school__',
    gradeLevel: '3eme',
  },
];

async function ensureDemoSchool(): Promise<void> {
  // schools_svc vit dans un autre schéma Prisma, on insère via SQL idempotent.
  // On résout d'abord par (name, region) (unique constraint préexistante) pour récupérer l'id réel.
  const existing = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
    `SELECT id FROM schools_svc.schools WHERE name = $1 AND region = $2 LIMIT 1`,
    DEMO_SCHOOL_NAME,
    DEMO_SCHOOL_REGION,
  );
  if (existing.length > 0) {
    const realId = existing[0].id;
    if (realId !== DEMO_SCHOOL_ID) {
      console.log(`Note: école démo existe avec id ${realId} ≠ ${DEMO_SCHOOL_ID} (réutilisation)`);
      // On modifie l'ID en mémoire pour l'aligner avec l'existant.
      (global as any).__DEMO_SCHOOL_ID__ = realId;
    }
    return;
  }
  await prisma.$executeRawUnsafe(
    `INSERT INTO schools_svc.schools (id, name, region, "createdAt", "updatedAt")
     VALUES ($1, $2, $3, NOW(), NOW())`,
    DEMO_SCHOOL_ID,
    DEMO_SCHOOL_NAME,
    DEMO_SCHOOL_REGION,
  );
}

function effectiveSchoolId(): string {
  return ((global as any).__DEMO_SCHOOL_ID__ as string) ?? DEMO_SCHOOL_ID;
}

async function main() {
  await ensureDemoSchool();

  const schoolId = effectiveSchoolId();
  for (const u of SEED_USERS) {
    const existing = await prisma.user.findUnique({ where: { identifier: u.identifier } });
    if (existing) {
      console.log(`✓ déjà présent : ${u.identifier} (${u.role})`);
      continue;
    }
    const passwordHash = await argon2.hash(u.password);
    const resolvedSchoolId = u.schoolId === '__demo_school__' ? schoolId : u.schoolId;
    await prisma.user.create({
      data: {
        identifier: u.identifier,
        passwordHash,
        fullName: u.fullName,
        role: u.role,
        ...(resolvedSchoolId ? { schoolId: resolvedSchoolId } : {}),
        ...(u.gradeLevel ? { gradeLevel: u.gradeLevel } : {}),
      },
    });
    console.log(`+ créé : ${u.identifier} / ${u.password} (${u.role})`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
