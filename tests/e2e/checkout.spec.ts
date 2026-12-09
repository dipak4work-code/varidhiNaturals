import { expect, test, type Page } from '@playwright/test';
import { dismissConsent } from './consent';

test.beforeEach(async ({ context, baseURL }) => dismissConsent(context, baseURL));

/** Add a product from its page and open checkout. */
async function addAndCheckout(page: Page, slug: string) {
  await page.goto(`/products/${slug}`);
  await page.getByRole('button', { name: /add to cart/i }).first().click();
  await expect(page.getByText('Added to cart').first()).toBeVisible();
  await page.goto('/cart');
  await expect(page.getByRole('heading', { name: 'Your cart' })).toBeVisible();
  await page.getByRole('link', { name: 'Proceed to checkout' }).click();
  await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible();
}

async function fillAddress(page: Page, a: { phone: string; pincode: string; city?: string }) {
  await page.getByLabel('Full name', { exact: true }).fill('E2E Buyer');
  await page.getByLabel('Mobile number', { exact: true }).fill(a.phone);
  await page.getByLabel('Pincode', { exact: true }).fill(a.pincode);
  await page.getByLabel('House / flat no., building, street', { exact: true }).fill('12 Lake View Road');
  if (a.city) await expect(page.getByLabel('City / town', { exact: true })).toHaveValue(a.city);
}

test('cash on delivery in Udaipur: order placed, invoice downloadable', async ({ page }) => {
  await addAndCheckout(page, 'jaggery-powder');
  await fillAddress(page, { phone: '9876500001', pincode: '313001', city: 'Udaipur' });
  await expect(page.getByText('Local delivery (Udaipur, Ahmedabad)')).toBeVisible();
  await page.getByRole('radio', { name: /cash on delivery/i }).check();
  await expect(page.getByText('Cash on delivery fee')).toBeVisible();
  await page.getByRole('button', { name: 'Place order' }).click();

  await expect(page).toHaveURL(/\/order\/VN-\d{4}-\d{6}$/);
  await expect(page.getByRole('heading', { name: /order is placed/i })).toBeVisible();
  const href = await page.getByRole('link', { name: /download invoice/i }).getAttribute('href');
  const pdf = await page.request.get(href!);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
});

test('COD is not offered outside Udaipur/Ahmedabad; UPI order to Mumbai completes via the gateway', async ({ page }) => {
  await addAndCheckout(page, 'premium-brown-sugar');
  await fillAddress(page, { phone: '9876500002', pincode: '400001', city: 'Mumbai' });
  await expect(page.getByText('Courier delivery')).toBeVisible();
  await expect(page.getByRole('radio', { name: /cash on delivery/i })).toBeDisabled();
  await expect(page.getByText(/only in Udaipur and Ahmedabad/)).toBeVisible();
  await page.getByRole('button', { name: /^Pay ₹/ }).click();
  await page.getByRole('dialog', { name: 'Test payment' }).getByRole('button', { name: 'Simulate success' }).click();
  await expect(page).toHaveURL(/\/order\/VN-/);
  await expect(page.getByRole('heading', { name: /order is placed/i })).toBeVisible();
  await expect(page.getByText(/IGST/)).toBeAttached();
});

test('failed payment keeps the order pending; retry from the order page succeeds', async ({ page }) => {
  await addAndCheckout(page, 'himalayan-pink-salt');
  await fillAddress(page, { phone: '9876500003', pincode: '302001', city: 'Jaipur' });
  await page.getByRole('radio', { name: /^UPI/ }).check();
  await page.getByRole('button', { name: /^Pay ₹/ }).click();
  await page.getByRole('dialog', { name: 'Test payment' }).getByRole('button', { name: 'Simulate failure' }).click();
  await expect(page).toHaveURL(/payment=failed/);
  await expect(page.getByRole('heading', { name: 'Complete your payment' })).toBeVisible();
  await page.getByRole('button', { name: /Pay ₹.* now/ }).click();
  await page.getByRole('dialog', { name: 'Test payment' }).getByRole('button', { name: 'Simulate success' }).click();
  await expect(page.getByRole('heading', { name: /order is placed/i })).toBeVisible();
});

test('another browser cannot open a guest order', async ({ page, browser }) => {
  await addAndCheckout(page, 'desi-khand');
  await fillAddress(page, { phone: '9876500004', pincode: '313002' });
  await page.getByRole('radio', { name: /cash on delivery/i }).check();
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page).toHaveURL(/\/order\/VN-/);
  const other = await browser.newPage();
  const res = await other.goto(new URL(page.url()).pathname);
  expect(res!.status()).toBe(404);
  const inv = await other.request.get(`/api/invoices/${page.url().split('/').pop()}`);
  expect(inv.status()).toBe(404);
});
