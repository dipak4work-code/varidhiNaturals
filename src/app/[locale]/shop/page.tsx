import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Breadcrumbs } from '@/components/storefront/Breadcrumbs';
import { ShopListing } from '@/components/storefront/ShopListing';
import type { Locale } from '@/i18n/routing';
import { alternatesFor } from '@/lib/seo/urls';

export async function generateMetadata({ params }: PageProps<'/[locale]/shop'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'shop' });
  return { title: t('title'), description: t('metaDescription'), alternates: alternatesFor(locale as Locale, '/shop') };
}

export default async function ShopPage({ params, searchParams }: PageProps<'/[locale]/shop'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tn] = await Promise.all([getTranslations('shop'), getTranslations('nav')]);
  return (
    <>
      <Breadcrumbs locale={locale as Locale} items={[{ name: tn('breadcrumbHome'), href: '/' }, { name: tn('shop'), href: '/shop' }]} />
      <h1 className="container-page pb-4 pt-3 text-3xl md:text-4xl">{t('title')}</h1>
      <ShopListing searchParams={await searchParams} />
    </>
  );
}
