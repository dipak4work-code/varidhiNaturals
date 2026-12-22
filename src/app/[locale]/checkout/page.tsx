import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { buttonClass } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { displayMobile, GST_STATES } from '@/lib/india';
import { localePath } from '@/lib/seo/urls';
import type { Locale } from '@/i18n/routing';
import { getCurrentUser } from '@/server/auth';
import { getCheckoutPrefill, quoteCheckout } from '@/server/services/checkout.service';
import { getSettings } from '@/server/settings';
import { getCartOwner } from '@/server/web-cookies';
import { onlineCheckoutOn } from '@/server/ordering-mode';
import { CheckoutForm, type CheckoutPrefill } from './CheckoutForm';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: PageProps<'/[locale]/checkout'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'checkout' });
  return { title: t('title'), robots: { index: false, follow: false } };
}

export default async function CheckoutPage({ params }: PageProps<'/[locale]/checkout'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, all, user] = await Promise.all([getTranslations('checkout'), getMessages(), getCurrentUser()]);
  const { owner } = await getCartOwner();
  const { features, checkout, cod } = await getSettings('features', 'checkout', 'cod');
  // Online checkout is off while orders are taken on WhatsApp (the cart shows the WhatsApp button instead).
  if (!onlineCheckoutOn(features)) redirect(localePath(locale as Locale, '/cart'));

  if (!user && !features.guestCheckout) {
    return (
      <div className="container-page py-12 text-center">
        <h1 className="text-3xl">{t('title')}</h1>
        <Link href={{ pathname: '/login', query: { next: '/checkout' } }} className={buttonClass('primary', 'lg', 'mt-6')}>{t('login')}</Link>
      </div>
    );
  }

  const saved = user ? await getCheckoutPrefill(user.id) : null;
  const a = saved?.address;
  const prefill: CheckoutPrefill = {
    name: a?.name ?? saved?.user?.name ?? '',
    phone: a ? displayMobile(a.phone) : user ? displayMobile(user.phone) : '',
    email: saved?.user?.email ?? '',
    line1: a?.line1 ?? '',
    line2: a?.line2 ?? '',
    landmark: a?.landmark ?? '',
    pincode: a?.pincode ?? '',
    city: a?.city ?? '',
    stateCode: a?.stateCode ?? '',
  };
  const quote = await quoteCheckout(owner, { pincode: prefill.pincode || undefined, stateCode: prefill.stateCode || undefined, paymentMethod: 'UPI' });
  if (quote.blocker === 'EMPTY') redirect(localePath(locale as Locale, '/cart'));
  if (!prefill.pincode && quote.cart.pincode) prefill.pincode = quote.cart.pincode;

  const states = Object.entries(GST_STATES).map(([code, name]) => ({ code, name })).sort((x, y) => x.name.localeCompare(y.name));
  const messages = { common: all.common, errors: all.errors, cart: all.cart, checkout: all.checkout };

  return (
    <div className="container-page py-8">
      <h1 className="text-3xl">{t('title')}</h1>
      <NextIntlClientProvider messages={messages}>
        <CheckoutForm
          initialQuote={quote}
          prefill={prefill}
          states={states}
          loggedInPhone={user ? displayMobile(user.phone) : null}
          canSaveAddress={Boolean(user) && !a}
          giftMax={checkout.giftMessageMaxLength}
          codMaxPaise={cod.maxOrderPaise}
        />
      </NextIntlClientProvider>
    </div>
  );
}
