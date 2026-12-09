import { gzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { dismissConsent } from './consent';

/** Spec: product page JS budget < 170 KB gzipped (first load, own scripts only; analytics load only after consent). */
const BUDGET_KB = 170;

test('product page JavaScript stays under the gzip budget', async ({ page, context, baseURL }) => {
  await dismissConsent(context, baseURL);
  const scripts: Array<Promise<{ url: string; gz: number }>> = [];
  page.on('response', (res) => {
    if (res.request().resourceType() !== 'script' || !res.url().startsWith(baseURL!)) return;
    scripts.push(res.body().then((b) => ({ url: res.url(), gz: gzipSync(b, { level: 9 }).length })).catch(() => ({ url: res.url(), gz: 0 })));
  });
  await page.goto('/products/jaggery-powder');
  await page.waitForLoadState('networkidle');
  const all = await Promise.all(scripts);
  const totalKb = all.reduce((n, s) => n + s.gz, 0) / 1024;
  console.log(`product page JS: ${totalKb.toFixed(1)} KB gzipped in ${all.length} files`);
  expect(totalKb).toBeLessThan(BUDGET_KB);
});

test('security headers are sent', async ({ request }) => {
  const res = await request.get('/');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['content-security-policy']).toContain('https://checkout.razorpay.com');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(h['x-powered-by']).toBeUndefined();
});
