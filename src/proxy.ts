import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

/** Next 16 "proxy" (formerly middleware): locale routing only. Auth is checked in pages and services. */
export default createMiddleware(routing);

export const config = {
  // Skip API, admin (English-only, not localised), feeds, Next internals and any file with an extension.
  matcher: ['/((?!api|admin|feeds|_next|_vercel|.*\\..*).*)'],
};
