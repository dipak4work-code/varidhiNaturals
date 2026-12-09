import { routing, type Locale } from '@/i18n/routing';

export const siteUrl = (): string => (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

/** Path for a locale under `as-needed` prefixing: en → "/x", hi → "/hi/x". */
export function localePath(locale: Locale, path: string): string {
  const clean = path === '/' ? '' : path;
  return locale === routing.defaultLocale ? clean || '/' : `/${locale}${clean}`;
}

/** canonical + hreflang alternates for generateMetadata. */
export function alternatesFor(locale: Locale, path: string) {
  return {
    canonical: localePath(locale, path),
    languages: {
      'en-IN': localePath('en', path),
      'hi-IN': localePath('hi', path),
      'x-default': localePath('en', path),
    },
  };
}
