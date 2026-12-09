import type { MetadataRoute } from 'next';
import { routing } from '@/i18n/routing';
import { localePath, siteUrl } from '@/lib/seo/urls';
import { listCatalogSlugs } from '@/server/services/catalog.service';
import { listRecipes } from '@/server/services/content.service';

export const revalidate = 3600;

const STATIC = ['/', '/shop', '/combos', '/recipes', '/our-story', '/quality', '/faq', '/contact', '/bulk-orders',
  '/policies/shipping', '/policies/returns', '/policies/privacy', '/policies/terms', '/policies/grievance'];

/** Every public page in EN and HI, each with hreflang alternates. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ products, combos, categories }, recipes] = await Promise.all([listCatalogSlugs(), listRecipes()]);
  const entries: Array<{ path: string; lastModified?: Date; priority: number }> = [
    ...STATIC.map((path) => ({ path, priority: path === '/' ? 1 : 0.6 })),
    ...categories.map((c) => ({ path: `/shop/${c.slug}`, lastModified: c.updatedAt, priority: 0.7 })),
    ...products.map((p) => ({ path: `/products/${p.slug}`, lastModified: p.updatedAt, priority: 0.9 })),
    ...combos.map((c) => ({ path: `/combos/${c.slug}`, lastModified: c.updatedAt, priority: 0.8 })),
    ...recipes.map((r) => ({ path: `/recipes/${r.slug}`, lastModified: r.updatedAt, priority: 0.5 })),
  ];
  const base = siteUrl();
  return entries.flatMap((e) =>
    routing.locales.map((locale) => ({
      url: base + localePath(locale, e.path),
      lastModified: e.lastModified,
      priority: e.priority,
      alternates: { languages: Object.fromEntries(routing.locales.map((l) => [`${l}-IN`, base + localePath(l, e.path)])) },
    })),
  );
}
