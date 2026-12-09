import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { dismissConsent } from './consent';

/** Automated WCAG 2.1 AA checks (axe-core) on every storefront template, in English and Hindi. */
const PAGES = [
  '/', '/shop', '/shop/jaggery', '/products/jaggery-powder', '/products/himalayan-pink-salt', '/products/kachi-ghani-mustard-oil',
  '/combos', '/combos/family-monthly-pack', '/recipes', '/recipes/til-gud-chikki', '/our-story', '/quality', '/faq',
  '/contact', '/bulk-orders', '/policies/shipping', '/search?q=gud', '/cart', '/track', '/login',
];

async function scan(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return r.violations.map((v) => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

test.describe('accessibility', () => {
  test.beforeEach(async ({ context, baseURL }) => dismissConsent(context, baseURL));

  for (const locale of ['', '/hi']) {
    for (const path of PAGES) {
      test(`axe: ${locale || '/en'}${path}`, async ({ page }) => {
        await page.goto(`${locale}${path}`);
        await page.waitForLoadState('networkidle');
        expect(await scan(page)).toEqual([]);
      });
    }
  }

  test('axe: cart with an item, checkout, and the cookie banner', async ({ page, context }) => {
    await page.goto('/products/jaggery-powder');
    await page.getByRole('button', { name: /add to cart/i }).first().click();
    await expect(page.getByRole('status').filter({ hasText: /added/i })).toHaveCount(1);
    await page.goto('/cart');
    expect(await scan(page)).toEqual([]);
    await page.goto('/checkout');
    expect(await scan(page)).toEqual([]);

    await context.clearCookies({ name: 'vn_consent' });
    await page.goto('/');
    await expect(page.getByRole('dialog', { name: 'Cookies on this site' })).toBeVisible();
    expect(await scan(page)).toEqual([]);
  });
});
