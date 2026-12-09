import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { dismissConsent } from './consent';

test.beforeEach(async ({ context, baseURL }) => dismissConsent(context, baseURL));

/**
 * Post-purchase flows. OTP login reads the code the console OTP provider prints, so this suite needs
 * E2E_SERVER_LOG = path of the running server's stdout log (e.g. `pnpm start -p 3100 > server.log`).
 */
const LOG = process.env.E2E_SERVER_LOG;

async function placeCodOrder(page: Page, phone: string) {
  await page.goto('/products/himalayan-pink-salt');
  await page.getByRole('button', { name: /add to cart/i }).first().click();
  await expect(page.getByText('Added to cart').first()).toBeVisible();
  await page.goto('/checkout');
  await page.getByLabel('Full name', { exact: true }).fill('Track Tester');
  await page.getByLabel('Mobile number', { exact: true }).fill(phone);
  await page.getByLabel('Pincode', { exact: true }).fill('313001');
  await page.getByLabel('House / flat no., building, street', { exact: true }).fill('7 Lake Palace Road');
  await expect(page.getByLabel('City / town', { exact: true })).toHaveValue('Udaipur');
  await page.getByRole('radio', { name: /cash on delivery/i }).check();
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page).toHaveURL(/\/order\/VN-\d{4}-\d{6}$/);
  return page.url().split('/').pop()!;
}

async function otpFromLog(phoneE164: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const lines = readFileSync(LOG!, 'utf8').split('\n').filter((l) => l.includes(`[otp:console] ${phoneE164}`));
    const m = lines.at(-1)?.match(/→ (\d{6})/);
    if (m) return m[1]!;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('OTP not found in server log');
}

test('track page: order number + phone shows status, wrong phone shows nothing; no PII in the URL', async ({ browser }) => {
  const page = await browser.newPage();
  const number = await placeCodOrder(page, '9876511001');
  const fresh = await browser.newPage(); // another device, no cookies
  await fresh.goto('/track');
  await fresh.getByLabel('Order number').fill(number);
  await fresh.getByLabel('Mobile number').fill('9876511999');
  await fresh.getByRole('button', { name: 'Track' }).click();
  await expect(fresh.getByText(/could not find an order/)).toBeVisible();
  await fresh.getByLabel('Mobile number').fill('98765 11001');
  await fresh.getByRole('button', { name: 'Track' }).click();
  await expect(fresh.getByText('Delivering to Udaipur')).toBeVisible();
  await expect(fresh.getByText('Lake Palace')).toHaveCount(0);
  expect(fresh.url()).toMatch(/\/track$/);
});

test('OTP login links guest orders; account orders, reorder, addresses', async ({ page }) => {
  test.skip(!LOG, 'set E2E_SERVER_LOG to the server log path');
  const phone = `98765${String(Date.now()).slice(-5)}`;
  const number = await placeCodOrder(page, phone);

  await page.goto('/login?next=/account/orders');
  await page.getByLabel('Mobile number').fill(phone);
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.getByLabel('6-digit code').fill(await otpFromLog(`+91${phone}`));
  await page.getByRole('button', { name: 'Verify and continue' }).click();
  await expect(page).toHaveURL(/\/account\/orders$/);
  await expect(page.getByText(number)).toBeVisible();

  await page.getByRole('button', { name: 'Order again' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByRole('heading', { name: 'Your cart' })).toBeVisible();

  await page.goto('/account/addresses');
  await page.getByRole('button', { name: 'Add a new address' }).click();
  await page.getByLabel('Full name').fill('Home');
  await page.getByLabel('Mobile number').fill(phone);
  await page.getByLabel('Pincode').fill('380015');
  await page.getByLabel('House / flat no., building, street').fill('22 SG Highway');
  await page.getByLabel('City / town').fill('Ahmedabad');
  await page.getByLabel('State').selectOption('24');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('22 SG Highway')).toBeVisible();
  await expect(page.getByText('Default')).toBeVisible();

  await page.goto('/account/delete');
  await page.getByRole('button', { name: 'Request deletion' }).click();
  await expect(page.getByRole('status')).toContainText('request was received');
});
