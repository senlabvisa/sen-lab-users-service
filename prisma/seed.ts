import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  const identifier = process.env.SEED_ADMIN_IDENTIFIER ?? 'admin/root';
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'admin123';
  const fullName = process.env.SEED_ADMIN_FULLNAME ?? 'Super Admin';

  const existing = await prisma.user.findUnique({ where: { identifier } });
  if (existing) {
    console.log(`Seed admin déjà présent (${identifier})`);
    return;
  }

  const passwordHash = await argon2.hash(password);
  await prisma.user.create({
    data: { identifier, passwordHash, fullName, role: 'admin' },
  });
  console.log(`Seed admin créé : ${identifier} / ${password}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
