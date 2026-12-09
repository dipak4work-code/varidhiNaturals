import { db } from '@/server/db';

/** Empty every table in the test database (keeps migrations). */
export async function resetDb(): Promise<void> {
  if (!process.env.DATABASE_URL?.includes('_test')) throw new Error('refusing to reset a non-test database');
  const rows = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (rows.length) {
    await db.$executeRawUnsafe(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  }
}

export async function makeUser(role: 'CUSTOMER' | 'STAFF' | 'ADMIN' = 'CUSTOMER', phone = '+919800000001') {
  return db.user.create({ data: { phone, role } });
}
