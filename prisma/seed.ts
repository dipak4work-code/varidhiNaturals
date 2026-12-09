/**
 * Idempotent seed. `pnpm db:seed`
 *  - Catalogue (categories, products, variants, combos, FBT): upserted — re-running applies price/text edits from seed-data.
 *  - Settings, pages, banners, home sections, recipes: created only if missing, so edits made in Prisma Studio
 *    (or the Phase 2 admin) survive. Set SEED_OVERWRITE=1 to force-reset them to the seed values.
 *  - SEED_ADMIN_PHONE=+91XXXXXXXXXX creates/promotes an ADMIN user.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { seedAll } from './seed-lib';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

async function main() {
  const overwrite = process.env.SEED_OVERWRITE === '1';
  console.log(`Seeding ${new URL(url!).pathname.slice(1)}${overwrite ? ' (overwrite)' : ''} ...`);
  await seedAll(db, {
    overwrite,
    adminPhone: process.env.SEED_ADMIN_PHONE,
    devExtras: process.env.NODE_ENV !== 'production',
  });
  const counts = {
    products: await db.product.count(),
    variants: await db.variant.count(),
    combos: await db.combo.count(),
    pages: await db.page.count(),
    recipes: await db.recipe.count(),
    settings: await db.setting.count(),
  };
  console.log('  done', counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
