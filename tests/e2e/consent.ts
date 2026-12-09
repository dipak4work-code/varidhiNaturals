import type { BrowserContext } from '@playwright/test';

/** Pretend the visitor already chose "only essential" so the cookie banner does not cover the page. */
export async function dismissConsent(context: BrowserContext, baseURL: string | undefined) {
  await context.addCookies([{ name: 'vn_consent', value: 'a0m0', url: baseURL ?? 'http://localhost:3100' }]);
}
