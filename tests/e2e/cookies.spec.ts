import { expect, test } from '@playwright/test';

test('cookie banner: nothing loads before consent; choice is remembered and can be reopened from the footer', async ({ page, context }) => {
  const trackers: string[] = [];
  page.on('request', (r) => {
    if (/googletagmanager|clarity\.ms|connect\.facebook\.net/.test(r.url())) trackers.push(r.url());
  });
  await page.goto('/');
  const banner = page.getByRole('dialog', { name: 'Cookies on this site' });
  await expect(banner).toBeVisible();
  await banner.getByRole('button', { name: 'Only essential' }).click();
  await expect(banner).toBeHidden();
  expect((await context.cookies()).find((c) => c.name === 'vn_consent')?.value).toBe('a0m0');

  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Cookies on this site' })).toBeHidden();
  expect(trackers).toEqual([]);

  await page.getByRole('button', { name: 'Cookie settings' }).click();
  await expect(banner).toBeVisible();
  await banner.getByRole('checkbox', { name: /Analytics/ }).check();
  await banner.getByRole('button', { name: 'Save choices' }).click();
  expect((await context.cookies()).find((c) => c.name === 'vn_consent')?.value).toBe('a1m0');
});
