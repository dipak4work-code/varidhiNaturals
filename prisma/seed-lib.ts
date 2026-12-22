/** Seed logic shared by prisma/seed.ts and the service tests. See prisma/seed.ts for behaviour. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client';
import { SETTING_DEFAULTS, SETTING_SCHEMAS, type SettingKey } from '../src/server/settings/schemas';
import { categories, combos, fbt, PACKER, products } from './seed-data/catalog';
import { banners, homeSections, pages, pincodes, recipes } from './seed-data/content';

/** A processed photo (scripts/process-assets.ts) replaces the SVG placeholder when it exists in public/. */
const photoOr = (svgUrl: string): string => {
  const photo = svgUrl.replace(/\.svg$/, '-1200.webp');
  return photo !== svgUrl && existsSync(join(process.cwd(), 'public', photo)) ? photo : svgUrl;
};

export interface SeedOptions {
  overwrite?: boolean;
  adminPhone?: string;
  devExtras?: boolean;
}

const rs = (rupees: number) => Math.round(rupees * 100);

async function seedSettings(db: PrismaClient, overwrite: boolean) {
  for (const key of Object.keys(SETTING_DEFAULTS) as SettingKey[]) {
    const value = SETTING_SCHEMAS[key].parse(SETTING_DEFAULTS[key]) as Prisma.InputJsonValue;
    await db.setting.upsert({ where: { key }, create: { key, value }, update: overwrite ? { value } : {} });
  }
}

async function seedCatalogue(db: PrismaClient) {
  const categoryIds = new Map<string, string>();
  for (const c of categories) {
    const row = await db.category.upsert({ where: { slug: c.slug }, create: c, update: c });
    categoryIds.set(c.slug, row.id);
  }

  const productIds = new Map<string, string>();
  for (const { variants, category, faqs, packImages, ...p } of products) {
    const data = { ...p, faqs, categoryId: categoryIds.get(category)!, manufacturerText: PACKER, countryOfOrigin: 'India' };
    const row = await db.product.upsert({ where: { slug: p.slug }, create: data, update: data });
    productIds.set(p.slug, row.id);

    for (const [i, v] of variants.entries()) {
      const vData = { label: v.label, weightGrams: v.weightGrams, mrpPaise: rs(v.mrp), pricePaise: rs(v.price), sortOrder: i, productId: row.id };
      await db.variant.upsert({
        where: { sku: v.sku },
        create: { ...vData, sku: v.sku, stock: v.stock },
        update: vData, // never reset stock on re-seed
      });
    }
    // Packs dropped from the catalogue are soft-deleted (kept for old orders and carts).
    await db.variant.updateMany({
      where: { productId: row.id, deletedAt: null, sku: { notIn: variants.map((v) => v.sku) } },
      data: { deletedAt: new Date() },
    });

    // Placeholder pack shots until real photos are processed (scripts/process-assets.ts).
    if ((await db.productImage.count({ where: { productId: row.id } })) === 0) {
      await db.productImage.createMany({
        data: [
          { productId: row.id, kind: 'FRONT', url: photoOr(`/images/products/${p.slug}-front.svg`), altEn: `${p.nameEn} pack, front`, altHi: `${p.nameHi} पैक, सामने`, sortOrder: 0 },
          { productId: row.id, kind: 'BACK_LABEL', url: photoOr(`/images/products/${p.slug}-back.svg`), altEn: `${p.nameEn} pack, back label`, altHi: `${p.nameHi} पैक, पीछे का लेबल`, sortOrder: 1 },
        ],
      });
    }
    // Swap placeholders for real photos once they have been processed (never touches other URLs).
    for (const kind of ['front', 'back'] as const) {
      const svg = `/images/products/${p.slug}-${kind}.svg`;
      const url = photoOr(svg);
      if (url !== svg) await db.productImage.updateMany({ where: { productId: row.id, url: svg }, data: { url } });
    }

    // One photo per pack size: once processed, they become the FRONT gallery (in catalogue order) and replace the
    // seed's single front image. Only seed-made front images (url starting with "<slug>-front") are removed.
    const packs = (packImages ?? [])
      .map((pk) => ({ ...pk, url: photoOr(`/images/products/${pk.file}-front.svg`) }))
      .filter((pk) => pk.url.endsWith('.webp'));
    if (packs.length) {
      await db.productImage.deleteMany({
        where: { productId: row.id, kind: 'FRONT', url: { startsWith: `/images/products/${p.slug}-front` } },
      });
      for (const [i, pk] of packs.entries()) {
        const img = { label: pk.label, sortOrder: i, altEn: `${p.nameEn} ${pk.label} pack`, altHi: `${p.nameHi} ${pk.label} पैक` };
        const existing = await db.productImage.findFirst({ where: { productId: row.id, url: pk.url } });
        if (existing) await db.productImage.update({ where: { id: existing.id }, data: img });
        else await db.productImage.create({ data: { ...img, productId: row.id, kind: 'FRONT', url: pk.url } });
      }
      await db.productImage.updateMany({ where: { productId: row.id, kind: 'BACK_LABEL' }, data: { sortOrder: packs.length } });
    }
  }

  for (const [slug, related] of Object.entries(fbt)) {
    for (const [i, r] of related.entries()) {
      const productId = productIds.get(slug)!;
      const relatedProductId = productIds.get(r)!;
      await db.frequentlyBoughtTogether.upsert({
        where: { productId_relatedProductId: { productId, relatedProductId } },
        create: { productId, relatedProductId, sortOrder: i },
        update: { sortOrder: i },
      });
    }
  }

  for (const { items, price, compareAt, ...c } of combos) {
    const data = { ...c, pricePaise: rs(price), compareAtPaise: rs(compareAt), imageUrl: photoOr(`/images/combos/${c.slug}.svg`) };
    const combo = await db.combo.upsert({ where: { slug: c.slug }, create: data, update: data });

    // Guard: compare-at must equal the sum of component website prices (docs/PLAN.md flag 3).
    let sum = 0;
    for (const [sku, qty] of items) {
      const variant = await db.variant.findUniqueOrThrow({ where: { sku } });
      sum += variant.pricePaise * qty;
      await db.comboItem.upsert({
        where: { comboId_variantId: { comboId: combo.id, variantId: variant.id } },
        create: { comboId: combo.id, variantId: variant.id, qty },
        update: { qty },
      });
    }
    // Items no longer in the catalogue's combo definition are removed (e.g. Chai Swap Kit: Gud 500 g → 1 kg).
    const skus = items.map(([sku]) => sku as string);
    await db.comboItem.deleteMany({ where: { comboId: combo.id, variant: { sku: { notIn: skus } } } });
    if (sum !== data.compareAtPaise) console.warn(`! ${c.slug}: compareAt ${data.compareAtPaise} ≠ component sum ${sum}`);
  }
}

async function seedContent(db: PrismaClient, overwrite: boolean) {
  for (const p of pages) {
    await db.page.upsert({ where: { slug: p.slug }, create: p, update: overwrite ? p : {} });
  }

  for (const { products: slugs, ...r } of recipes) {
    const data = { ...r, imageUrl: `/images/recipes/${r.slug}.svg` };
    const recipe = await db.recipe.upsert({ where: { slug: r.slug }, create: data, update: overwrite ? data : {} });
    for (const slug of slugs) {
      const product = await db.product.findUniqueOrThrow({ where: { slug } });
      await db.recipeProduct.upsert({
        where: { recipeId_productId: { recipeId: recipe.id, productId: product.id } },
        create: { recipeId: recipe.id, productId: product.id },
        update: {},
      });
    }
  }

  for (const banner of banners) {
    const b = { ...banner, imageUrl: photoOr(banner.imageUrl) };
    const existing = await db.banner.findFirst({ where: { placement: b.placement, sortOrder: b.sortOrder, deletedAt: null } });
    if (!existing) await db.banner.create({ data: b });
    else if (overwrite) await db.banner.update({ where: { id: existing.id }, data: b });
    else if (existing.imageUrl === banner.imageUrl && b.imageUrl !== banner.imageUrl) {
      await db.banner.update({ where: { id: existing.id }, data: { imageUrl: b.imageUrl } }); // placeholder → photo
    }
  }

  for (const s of homeSections) {
    const data = { ...s, config: (s as { config?: Prisma.InputJsonValue }).config ?? {} };
    await db.homeSection.upsert({ where: { key: s.key }, create: data, update: overwrite ? data : {} });
  }

  for (const p of pincodes) {
    await db.pincode.upsert({ where: { pincode: p.pincode }, create: p, update: p });
  }
}

async function seedDevExtras(db: PrismaClient) {
  await db.coupon.upsert({
    where: { code: 'TEST10' },
    create: { code: 'TEST10', type: 'PERCENT', value: 10, maxDiscountPaise: 5000, minOrderPaise: 29900 },
    update: {},
  });
}

async function seedAdmin(db: PrismaClient, phone: string) {
  if (!/^\+91[6-9]\d{9}$/.test(phone)) throw new Error('SEED_ADMIN_PHONE must look like +919876543210');
  await db.user.upsert({ where: { phone }, create: { phone, role: 'ADMIN', name: 'Owner' }, update: { role: 'ADMIN' } });
  console.log(`  admin: ${phone}`);
}

export async function seedAll(db: PrismaClient, opts: SeedOptions = {}): Promise<void> {
  const overwrite = opts.overwrite ?? false;
  await seedSettings(db, overwrite);
  await seedCatalogue(db);
  await seedContent(db, overwrite);
  if (opts.devExtras) await seedDevExtras(db);
  if (opts.adminPhone) await seedAdmin(db, opts.adminPhone);
}
