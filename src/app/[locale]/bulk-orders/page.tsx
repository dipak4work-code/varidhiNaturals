import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Breadcrumbs } from '@/components/storefront/Breadcrumbs';
import type { Locale } from '@/i18n/routing';
import { alternatesFor } from '@/lib/seo/urls';
import { BulkForm } from './BulkForm';

export async function generateMetadata({ params }: PageProps<'/[locale]/bulk-orders'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'bulk' });
  return { title: t('title'), description: t('metaDescription'), alternates: alternatesFor(locale as Locale, '/bulk-orders') };
}

export default async function BulkOrdersPage({ params }: PageProps<'/[locale]/bulk-orders'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tn] = await Promise.all([getTranslations('bulk'), getTranslations('nav')]);
  return (
    <>
      <Breadcrumbs locale={locale as Locale} items={[{ name: tn('breadcrumbHome'), href: '/' }, { name: tn('bulk'), href: '/bulk-orders' }]} />
      <div className="container-page max-w-3xl pb-14 pt-3">
        <h1 className="text-3xl md:text-4xl">{t('title')}</h1>
        <p className="mt-2 text-lead text-ink-muted">{t('intro')}</p>
        <BulkForm />
      </div>
    </>
  );
}
