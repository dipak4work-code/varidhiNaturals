import 'server-only';
import { cache } from 'react';
import { z } from 'zod';
import { db } from '../db';
import type { Prisma } from '@/generated/prisma/client';
import type { FeedRow } from '@/lib/feeds';

/** Public catalogue reads. Soft-deleted and inactive records are never returned. */

const liveVariant = { isActive: true, deletedAt: null } satisfies Prisma.VariantWhereInput;
const visibleProduct = { deletedAt: null, status: { in: ['ACTIVE', 'COMING_SOON'] } } satisfies Prisma.ProductWhereInput;

const cardInclude = {
  category: { select: { slug: true, nameEn: true, nameHi: true, tint: true } },
  variants: { where: liveVariant, orderBy: [{ sortOrder: 'asc' }, { weightGrams: 'asc' }] },
  images: { orderBy: { sortOrder: 'asc' }, take: 1, where: { kind: 'FRONT' } },
} satisfies Prisma.ProductInclude;

export type ProductCardData = Prisma.ProductGetPayload<{ include: typeof cardInclude }>;

export const listCategories = cache(() =>
  db.category.findMany({ orderBy: { sortOrder: 'asc' } }),
);

export const listProductsInput = z.object({
  category: z.string().trim().max(60).optional(),
  /** Exact pack size in grams, e.g. 500 or 1000. */
  size: z.coerce.number().int().positive().optional(),
  sort: z.enum(['featured', 'price_asc', 'price_desc']).catch('featured').default('featured'),
  q: z.string().trim().max(60).optional(),
});
export type ListProductsInput = z.input<typeof listProductsInput>;

/** Shop / category / search listing. Price sort uses the cheapest live variant (or the selected size). */
export async function listProducts(raw: unknown = {}): Promise<ProductCardData[]> {
  const f = listProductsInput.parse(raw);
  const q = f.q?.replace(/[%_]/g, '');
  const products = await db.product.findMany({
    where: {
      ...visibleProduct,
      ...(f.category ? { category: { slug: f.category } } : {}),
      ...(q
        ? {
            OR: [
              { nameEn: { contains: q, mode: 'insensitive' } },
              { nameHi: { contains: q } },
              { shortEn: { contains: q, mode: 'insensitive' } },
              { category: { nameEn: { contains: q, mode: 'insensitive' } } },
              { category: { nameHi: { contains: q } } },
            ],
          }
        : {}),
      ...(f.size ? { variants: { some: { ...liveVariant, weightGrams: f.size } } } : {}),
    },
    include: cardInclude,
    orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
  });
  // When filtering by size, show that variant first on the card.
  if (f.size) for (const p of products) p.variants.sort((a, b) => Number(b.weightGrams === f.size) - Number(a.weightGrams === f.size));
  if (f.sort === 'featured') return products;
  const price = (p: ProductCardData) => p.variants[0]?.pricePaise ?? Number.MAX_SAFE_INTEGER;
  return products.sort((a, b) => (f.sort === 'price_asc' ? price(a) - price(b) : price(b) - price(a)));
}

/** Distinct live pack sizes (grams) for the size filter. */
export const listPackSizes = cache(async (): Promise<number[]> => {
  const rows = await db.variant.findMany({
    where: { ...liveVariant, product: visibleProduct },
    distinct: ['weightGrams'],
    select: { weightGrams: true },
    orderBy: { weightGrams: 'asc' },
  });
  return rows.map((r) => r.weightGrams);
});

export const getProductRating = cache(async (productId: string) => {
  const agg = await db.review.aggregate({ where: { productId, status: 'APPROVED' }, _avg: { rating: true }, _count: true });
  return { average: agg._avg.rating ?? 0, count: agg._count };
});

export async function searchCombos(q: string) {
  const term = q.trim().replace(/[%_]/g, '');
  if (!term) return [];
  return db.combo.findMany({
    where: { isActive: true, deletedAt: null, OR: [{ nameEn: { contains: term, mode: 'insensitive' } }, { nameHi: { contains: term } }] },
    include: comboInclude,
    orderBy: { sortOrder: 'asc' },
  });
}

/** Slugs + update times for sitemap and generateStaticParams. */
export const listCatalogSlugs = cache(async () => {
  const [products, combos, categories] = await Promise.all([
    db.product.findMany({ where: visibleProduct, select: { slug: true, updatedAt: true } }),
    db.combo.findMany({ where: { isActive: true, deletedAt: null }, select: { slug: true, updatedAt: true } }),
    db.category.findMany({ select: { slug: true, updatedAt: true } }),
  ]);
  return { products, combos, categories };
});

export const getCategoryBySlug = cache((slug: string) => db.category.findUnique({ where: { slug } }));

export const getProductBySlug = cache((slug: string) =>
  db.product.findFirst({
    where: { slug, ...visibleProduct },
    include: {
      category: true,
      variants: { where: liveVariant, orderBy: [{ sortOrder: 'asc' }, { weightGrams: 'asc' }] },
      images: { orderBy: { sortOrder: 'asc' } },
      reviews: { where: { status: 'APPROVED' }, orderBy: { createdAt: 'desc' }, take: 20 },
      boughtTogether: { orderBy: { sortOrder: 'asc' }, include: { relatedProduct: { include: cardInclude } } },
    },
  }),
);

const comboInclude = {
  items: { include: { variant: { include: { product: { select: { slug: true, nameEn: true, nameHi: true } } } } } },
} satisfies Prisma.ComboInclude;
export type ComboData = Prisma.ComboGetPayload<{ include: typeof comboInclude }>;

export const listCombos = cache(() =>
  db.combo.findMany({ where: { isActive: true, deletedAt: null }, include: comboInclude, orderBy: { sortOrder: 'asc' } }),
);

export const getComboBySlug = cache((slug: string) =>
  db.combo.findFirst({ where: { slug, isActive: true, deletedAt: null }, include: comboInclude }),
);

/**
 * Cart upsell: "frequently bought together" products of what is in the cart, then featured products,
 * excluding anything already in the cart and anything without a live in-stock variant.
 */
export async function listUpsellProducts(inCartProductIds: string[], limit = 4): Promise<ProductCardData[]> {
  const sellable = { ...visibleProduct, status: 'ACTIVE' as const, variants: { some: { ...liveVariant, stock: { gt: 0 } } } };
  const related = inCartProductIds.length
    ? await db.frequentlyBoughtTogether.findMany({
        where: { productId: { in: inCartProductIds }, relatedProductId: { notIn: inCartProductIds }, relatedProduct: sellable },
        orderBy: { sortOrder: 'asc' },
        include: { relatedProduct: { include: cardInclude } },
      })
    : [];
  const out = new Map<string, ProductCardData>();
  for (const r of related) if (out.size < limit) out.set(r.relatedProduct.id, r.relatedProduct);
  if (out.size < limit) {
    const more = await db.product.findMany({
      where: { ...sellable, id: { notIn: [...inCartProductIds, ...out.keys()] } },
      include: cardInclude,
      orderBy: [{ sortOrder: 'asc' }],
      take: limit - out.size,
    });
    for (const p of more) out.set(p.id, p);
  }
  return [...out.values()];
}

/** One sellable item for the Google Merchant / Meta catalogue feeds (ids match Pixel/CAPI content ids). */
export type FeedItem = FeedRow;

export async function listFeedItems(): Promise<FeedItem[]> {
  const [products, combos] = await Promise.all([
    db.product.findMany({
      where: { deletedAt: null, status: 'ACTIVE' },
      include: {
        category: { select: { nameEn: true } },
        variants: { where: liveVariant, orderBy: [{ sortOrder: 'asc' }, { weightGrams: 'asc' }] },
        images: { where: { kind: 'FRONT' }, orderBy: { sortOrder: 'asc' }, take: 1 },
      },
      orderBy: { sortOrder: 'asc' },
    }),
    db.combo.findMany({
      where: { isActive: true, deletedAt: null },
      include: { items: { include: { variant: { include: { product: { select: { status: true, deletedAt: true } } } } } } },
      orderBy: { sortOrder: 'asc' },
    }),
  ]);
  const items: FeedItem[] = [];
  for (const p of products) {
    for (const v of p.variants) {
      items.push({
        id: v.sku, groupId: p.variants.length > 1 ? p.slug : null,
        title: `${p.nameEn} ${v.label}`, description: p.shortEn ? `${p.shortEn}. ${p.descriptionEn}` : p.descriptionEn,
        path: `/products/${p.slug}`, imagePath: p.images[0]?.url ?? null,
        mrpPaise: v.mrpPaise, pricePaise: v.pricePaise, inStock: v.stock > 0,
        productType: p.category.nameEn, weightGrams: v.weightGrams,
      });
    }
  }
  for (const c of combos) {
    const live = c.items.length > 0 && c.items.every((i) => i.variant.isActive && !i.variant.deletedAt && i.variant.product.status === 'ACTIVE' && !i.variant.product.deletedAt);
    if (!live) continue;
    items.push({
      id: `combo-${c.slug}`, groupId: null, title: c.nameEn, description: c.descriptionEn,
      path: `/combos/${c.slug}`, imagePath: c.imageUrl,
      mrpPaise: c.compareAtPaise, pricePaise: c.pricePaise,
      inStock: c.items.every((i) => i.variant.stock >= i.qty), productType: 'Combos', weightGrams: null,
    });
  }
  return items;
}
