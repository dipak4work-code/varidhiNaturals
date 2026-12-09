import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Breadcrumbs } from '@/components/storefront/Breadcrumbs';
import { ComboCard } from '@/components/storefront/ComboCard';
import type { Locale } from '@/i18n/routing';
import { alternatesFor } from '@/lib/seo/urls';
import { listCombos } from '@/server/services/catalog.service';

export async function generateMetadata({ params }: PageProps<'/[locale]/combos'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'combos' });
  return { title: t('title'), description: t('metaDescription'), alternates: alternatesFor(locale as Locale, '/combos') };
}

export default async function CombosPage({ params }: PageProps<'/[locale]/combos'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tn, combos] = await Promise.all([getTranslations('combos'), getTranslations('nav'), listCombos()]);
  return (
    <>
      <Breadcrumbs locale={locale as Locale} items={[{ name: tn('breadcrumbHome'), href: '/' }, { name: tn('combos'), href: '/combos' }]} />
      <div className="container-page pb-12 pt-3">
        <h1 className="text-3xl md:text-4xl">{t('title')}</h1>
        <p className="mt-2 max-w-2xl text-lead text-ink-muted">{t('intro')}</p>
        <ul className="mt-6 grid gap-4 md:grid-cols-2 md:gap-5">
          {combos.map((c) => <li key={c.id}><ComboCard combo={c} /></li>)}
        </ul>
      </div>
    </>
  );
}
