import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import type { Locale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { alternatesFor } from '@/lib/seo/urls';
import { TrackForm } from './TrackForm';

export async function generateMetadata({ params }: PageProps<'/[locale]/track'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'track' });
  return { title: t('title'), description: t('intro'), alternates: alternatesFor(locale as Locale, '/track'), robots: { index: false, follow: true } };
}

/** Static shell; the lookup is a POST Server Action, so the page stays cacheable and no PII lands in URLs. */
export default async function TrackPage({ params }: PageProps<'/[locale]/track'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, all] = await Promise.all([getTranslations('track'), getMessages()]);
  return (
    <div className="container-page max-w-3xl py-10">
      <h1 className="text-3xl">{t('title')}</h1>
      <p className="mt-2 text-lg text-ink-muted">{t('intro')}</p>
      <div className="mt-6">
        <NextIntlClientProvider messages={{ track: all.track, order: all.order, errors: all.errors }}>
          <TrackForm />
        </NextIntlClientProvider>
      </div>
      <p className="mt-8 text-ink-muted"><Link href="/account/orders" className="underline">{t('loginHint')}</Link></p>
    </div>
  );
}
