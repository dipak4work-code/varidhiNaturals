import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Breadcrumbs } from '@/components/storefront/Breadcrumbs';
import { ShopListing } from '@/components/storefront/ShopListing';
import type { Locale } from '@/i18n/routing';
import { tr } from '@/lib/i18n-fields';
import { alternatesFor } from '@/lib/seo/urls';
import { getCategoryBySlug } from '@/server/services/catalog.service';

export async function generateMetadata({ params }: PageProps<'/[locale]/shop/[category]'>): Promise<Metadata> {
  const { locale, category } = await params;
  const c = await getCategoryBySlug(category);
  if (!c) return {};
  const t = await getTranslations({ locale, namespace: 'shop' });
  const name = tr(locale, c.nameEn, c.nameHi);
  return { title: name, description: t('categoryMeta', { category: name }), alternates: alternatesFor(locale as Locale, `/shop/${category}`) };
}

export default async function CategoryPage({ params, searchParams }: PageProps<'/[locale]/shop/[category]'>) {
  const { locale, category } = await params;
  setRequestLocale(locale);
  const c = await getCategoryBySlug(category);
  if (!c) notFound();
  const tn = await getTranslations('nav');
  const name = tr(locale, c.nameEn, c.nameHi);
  return (
    <>
      <Breadcrumbs
        locale={locale as Locale}
        items={[{ name: tn('breadcrumbHome'), href: '/' }, { name: tn('shop'), href: '/shop' }, { name, href: `/shop/${category}` }]}
      />
      <h1 className="container-page pb-4 pt-3 text-3xl md:text-4xl">{name}</h1>
      <ShopListing category={category} searchParams={await searchParams} />
    </>
  );
}
