import { getLocale, getTranslations } from 'next-intl/server';
import { buttonClass } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { Link } from '@/i18n/navigation';
import { tr } from '@/lib/i18n-fields';
import { listCategories, listPackSizes, listProducts, listProductsInput } from '@/server/services/catalog.service';
import { ProductGrid } from './ProductCard';

const sizeLabel = (g: number) => (g >= 1000 ? `${g / 1000} kg` : `${g} g`);

/** Shop + category listing with GET-form filters (works without JavaScript). */
export async function ShopListing({ category, searchParams }: { category?: string; searchParams: Record<string, string | string[] | undefined> }) {
  const one = (k: string) => (typeof searchParams[k] === 'string' ? (searchParams[k] as string) : undefined);
  const filters = listProductsInput.safeParse({ category, size: one('size'), sort: one('sort') });
  const f = filters.success ? filters.data : { category, sort: 'featured' as const, size: undefined };
  const [products, categories, sizes, t, locale] = await Promise.all([
    listProducts(f),
    listCategories(),
    listPackSizes(),
    getTranslations('shop'),
    getLocale(),
  ]);
  const qs = new URLSearchParams();
  if (f.size) qs.set('size', String(f.size));
  if (f.sort && f.sort !== 'featured') qs.set('sort', f.sort);
  const suffix = qs.toString() ? `?${qs}` : '';
  const action = category ? `/shop/${category}` : '/shop';

  return (
    <div className="container-page pb-12">
      <nav aria-label={t('filterCategory')} className="-mx-4 overflow-x-auto px-4 pb-2">
        <ul className="flex gap-2">
          {[{ slug: undefined as string | undefined, label: t('allCategories') }, ...categories.map((c) => ({ slug: c.slug, label: tr(locale, c.nameEn, c.nameHi) }))].map((c) => {
            const active = c.slug === category;
            return (
              <li key={c.slug ?? 'all'}>
                <Link
                  href={`${c.slug ? `/shop/${c.slug}` : '/shop'}${suffix}`}
                  aria-current={active ? 'page' : undefined}
                  className={cn('inline-flex min-h-11 items-center whitespace-nowrap rounded-pill border-2 px-4 font-heading font-semibold', active ? 'border-leaf-900 bg-leaf-900 text-paper' : 'border-line bg-paper text-ink hover:border-leaf-900')}
                >
                  {c.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <form method="get" action={locale === 'hi' ? `/hi${action}` : action} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col text-[0.95rem] font-semibold">
          {t('filterSize')}
          <select name="size" defaultValue={f.size ? String(f.size) : ''} className="mt-1 h-11 rounded-pill border border-line bg-paper px-4 font-normal">
            <option value="">{t('allSizes')}</option>
            {sizes.map((s) => (
              <option key={s} value={s}>{sizeLabel(s)}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col text-[0.95rem] font-semibold">
          {t('sort')}
          <select name="sort" defaultValue={f.sort} className="mt-1 h-11 rounded-pill border border-line bg-paper px-4 font-normal">
            <option value="featured">{t('sortFeatured')}</option>
            <option value="price_asc">{t('sortPriceAsc')}</option>
            <option value="price_desc">{t('sortPriceDesc')}</option>
          </select>
        </label>
        <button className={buttonClass('outline', 'sm')}>{t('apply')}</button>
      </form>

      <div className="mt-6">
        {products.length > 0 ? (
          <ProductGrid products={products} priorityCount={2} headingLevel={2} />
        ) : (
          <div className="rounded-card bg-paper p-8 text-center">
            <p className="text-ink-muted">{t('empty')}</p>
            <Link href={action} className={buttonClass('outline', 'sm', 'mt-4')}>{t('clearFilters')}</Link>
          </div>
        )}
      </div>
    </div>
  );
}
