import type { Metadata, Viewport } from 'next';
import { Mukta, Poppins } from 'next/font/google';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { BottomNav } from '@/components/storefront/BottomNav';
import { CartProvider } from '@/components/storefront/CartContext';
import { ConsentManager } from '@/components/storefront/ConsentManager';
import { Footer } from '@/components/storefront/Footer';
import { Header } from '@/components/storefront/Header';
import { OfferStrip } from '@/components/storefront/OfferStrip';
import { WhatsAppFab } from '@/components/storefront/WhatsAppFab';
import { routing, type Locale } from '@/i18n/routing';
import { CONSENT_PREPAINT_SCRIPT } from '@/lib/consent';
import { alternatesFor, siteUrl } from '@/lib/seo/urls';
import { isWhatsAppOrdering } from '@/server/ordering-mode';
import '../globals.css';

const poppins = Poppins({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-poppins', display: 'swap' });
// Only the Latin subset is preloaded (~40 KB). Devanagari faces (~65 KB per weight) are still declared via
// unicode-range and download on demand when Hindi text renders, instead of competing with LCP on every page.
const mukta = Mukta({ subsets: ['latin'], weight: ['400', '600', '700'], variable: '--font-mukta', display: 'swap' });

/** CMS-driven content (offer strip, footer details) refreshes at most every 5 minutes. */
export const revalidate = 300;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: t('defaultTitle'), template: `%s | ${t('siteName')}` },
    description: t('defaultDescription'),
    alternates: alternatesFor(locale as Locale, '/'),
    openGraph: { siteName: t('siteName'), locale: locale === 'hi' ? 'hi_IN' : 'en_IN', type: 'website' },
  };
}

export const viewport: Viewport = { themeColor: '#1F4D0B', width: 'device-width', initialScale: 1 };

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations('nav');
  const all = await getMessages();
  // Ship only the namespaces client components use, to keep the JS budget small.
  const clientMessages = { nav: all.nav, auth: all.auth, errors: all.errors, common: all.common, product: all.product, pincodeErrors: all.pincodeErrors, bulk: all.bulk, consent: all.consent };

  return (
    // suppressHydrationWarning: CONSENT_PREPAINT_SCRIPT may add data-consented to <html> before hydration.
    <html lang={locale} className={`${poppins.variable} ${mukta.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: CONSENT_PREPAINT_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-pill focus:bg-paper focus:px-4 focus:py-2">
          {t('skipToContent')}
        </a>
        <NextIntlClientProvider messages={clientMessages}>
          <CartProvider>
          <OfferStrip />
          <Header />
          <main id="main" className="pb-bottom-nav flex-1">
            {children}
          </main>
          <Footer />
          <WhatsAppFab />
          <BottomNav showAccount={!isWhatsAppOrdering()} />
          <ConsentManager />
          </CartProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
