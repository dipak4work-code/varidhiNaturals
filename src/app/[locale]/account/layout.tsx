import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import type { Locale } from '@/i18n/routing';
import { localePath } from '@/lib/seo/urls';
import { requireUser } from '@/server/auth';
import { getSettings } from '@/server/settings';
import { AccountNav } from './AccountClient';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Every /account page requires a signed-in customer; data is per-user, so nothing here is cached. */
export default async function AccountLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  await requireUser(localePath(locale as Locale, '/login?next=/account'));
  const [t, all, { features }] = await Promise.all([getTranslations('account'), getMessages(), getSettings('features')]);
  const items = [
    { href: '/account', label: t('overview') },
    { href: '/account/orders', label: t('orders') },
    { href: '/account/addresses', label: t('addresses') },
    ...(features.reviews ? [{ href: '/account/reviews', label: t('reviews') }] : []),
    ...(features.subscriptions ? [{ href: '/account/subscriptions', label: t('subscriptions') }] : []),
    { href: '/account/delete', label: t('deleteAccount') },
  ];
  return (
    <NextIntlClientProvider messages={{ account: all.account, errors: all.errors, checkout: all.checkout, common: all.common, nav: all.nav }}>
      <div className="container-page max-w-4xl py-8">
        <h1 className="text-3xl">{t('title')}</h1>
        <div className="mt-4"><AccountNav items={items} /></div>
        <div className="mt-8">{children}</div>
      </div>
    </NextIntlClientProvider>
  );
}
