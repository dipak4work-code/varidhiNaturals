import { setRequestLocale } from 'next-intl/server';
import { CmsPage, cmsMetadata } from '@/components/storefront/CmsPage';
import type { Locale } from '@/i18n/routing';

export async function generateMetadata({ params }: PageProps<'/[locale]/faq'>) {
  return cmsMetadata((await params).locale, 'faq', '/faq');
}

export default async function FaqPage({ params }: PageProps<'/[locale]/faq'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <CmsPage locale={locale as Locale} slug="faq" path="/faq" faqSchema />;
}
