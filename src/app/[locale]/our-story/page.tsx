import { setRequestLocale } from 'next-intl/server';
import { CmsPage, cmsMetadata } from '@/components/storefront/CmsPage';
import type { Locale } from '@/i18n/routing';

export async function generateMetadata({ params }: PageProps<'/[locale]/our-story'>) {
  return cmsMetadata((await params).locale, 'our-story', '/our-story');
}

export default async function Page({ params }: PageProps<'/[locale]/our-story'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <CmsPage locale={locale as Locale} slug="our-story" path="/our-story" />;
}
