import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ComboCard } from '@/components/storefront/ComboCard';
import { ProductGrid } from '@/components/storefront/ProductCard';
import { Icon } from '@/components/ui/Icon';
import type { Locale } from '@/i18n/routing';
import { alternatesFor } from '@/lib/seo/urls';
import { listProducts, searchCombos } from '@/server/services/catalog.service';

export async function generateMetadata({ params }: PageProps<'/[locale]/search'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'search' });
  return { title: t('title'), description: t('metaDescription'), alternates: alternatesFor(locale as Locale, '/search'), robots: { index: false, follow: true } };
}

export default async function SearchPage({ params, searchParams }: PageProps<'/[locale]/search'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const raw = (await searchParams).q;
  const q = (typeof raw === 'string' ? raw : '').trim().slice(0, 60);
  const [t, tc] = await Promise.all([getTranslations('search'), getTranslations('common')]);
  const [products, combos] = q ? await Promise.all([listProducts({ q }), searchCombos(q)]) : [[], []];
  const total = products.length + combos.length;

  return (
    <div className="container-page py-8">
      <h1 className="text-3xl">{q ? t('resultsFor', { q }) : t('title')}</h1>
      <form role="search" action={locale === 'hi' ? '/hi/search' : '/search'} className="mt-5 max-w-xl">
        <label className="relative block">
          <span className="sr-only">{t('label')}</span>
          <Icon name="search" size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input type="search" name="q" defaultValue={q} placeholder={t('placeholder')} className="h-12 w-full rounded-pill border border-line bg-paper pl-11 pr-4 text-lg focus:border-leaf-900 focus:outline-none" />
        </label>
      </form>
      {q ? (
        <p className="mt-4 text-ink-muted" aria-live="polite">{total === 0 ? t('empty', { q }) : tc('results', { count: total })}</p>
      ) : null}
      {products.length > 0 ? <div className="mt-6"><ProductGrid products={products} headingLevel={2} /></div> : null}
      {combos.length > 0 ? (
        <section className="mt-10" aria-labelledby="combo-results">
          <h2 id="combo-results" className="text-2xl">{t('combos')}</h2>
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {combos.map((c) => <li key={c.id}><ComboCard combo={c} /></li>)}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
