import { setRequestLocale } from 'next-intl/server';
import { CmsPage, cmsMetadata } from '@/components/storefront/CmsPage';
import type { Locale } from '@/i18n/routing';

export async function generateMetadata({ params }: PageProps<'/[locale]/quality'>) {
  return cmsMetadata((await params).locale, 'quality', '/quality');
}

export default async function Page({ params }: PageProps<'/[locale]/quality'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <CmsPage locale={locale as Locale} slug="quality" path="/quality" />;
}
