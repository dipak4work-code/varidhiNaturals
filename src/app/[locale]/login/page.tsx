import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import type { Locale } from '@/i18n/routing';
import { localePath } from '@/lib/seo/urls';
import { isWhatsAppOrdering } from '@/server/ordering-mode';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { robots: { index: false } };

/** Only same-site relative paths are accepted as a post-login destination. */
const safeNext = (v: string | string[] | undefined) =>
  typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') ? v : '/account';

export default async function LoginPage({ params, searchParams }: PageProps<'/[locale]/login'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  // WhatsApp ordering mode has no OTP SMS provider, so nobody could receive a login code.
  if (isWhatsAppOrdering()) redirect(localePath(locale as Locale, '/'));
  const t = await getTranslations('auth');
  const next = safeNext((await searchParams).next);
  return (
    <section className="container-page max-w-md py-10">
      <h1 className="text-3xl">{t('loginTitle')}</h1>
      <p className="mt-2 text-ink-muted">{t('loginIntro')}</p>
      <LoginForm next={next} />
    </section>
  );
}
