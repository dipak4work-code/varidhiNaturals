import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['en', 'hi'],
  defaultLocale: 'en',
  // English at /products/..., Hindi at /hi/products/...
  localePrefix: 'as-needed',
  // Do not auto-redirect by Accept-Language: URLs stay canonical for SEO; users switch via EN/हिं.
  localeDetection: false,
});

export type Locale = (typeof routing.locales)[number];
