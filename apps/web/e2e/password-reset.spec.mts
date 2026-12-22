import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_SITE_SETTINGS } from '@caffeinawa/types';

const token = 'c'.repeat(64);

async function mockApi(page: Page) {
  const posts: { path: string; body: unknown }[] = [];
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'content-type',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    };
    if (route.request().method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers });
    if (path.endsWith('/site/settings'))
      return route.fulfill({ headers, json: DEFAULT_SITE_SETTINGS });
    if (path.endsWith('/auth/security'))
      return route.fulfill({
        headers,
        json: { enabled: false, siteKey: null, passwordResetAvailable: true },
      });
    if (route.request().method() === 'POST') {
      posts.push({ path, body: route.request().postDataJSON() });
      return route.fulfill({
        headers,
        status: 201,
        json: path.endsWith('/forgot') ? { requested: true } : { reset: true },
      });
    }
    await route.abort();
    throw new Error(`Unexpected API request: ${path}`);
  });
  return posts;
}

const fitsScreen = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('requests a reset link from the sign-in page', async ({
  page,
}, testInfo) => {
  const posts = await mockApi(page);
  await page.goto('/login/');
  await page.getByRole('link', { name: 'Forgot your password?' }).click();
  await expect(
    page.getByRole('heading', { name: 'Forgot your password?' }),
  ).toBeVisible();
  await expect(page).toHaveTitle(/Forgot your password/);

  await page.getByLabel('Email address').fill('customer@example.test');
  await page.getByRole('button', { name: 'Send reset link' }).click();

  await expect(page.getByText('Check your inbox.')).toBeVisible();
  expect(posts).toEqual([
    {
      path: '/api/auth/password/forgot',
      body: { email: 'customer@example.test' },
    },
  ]);
  expect(await fitsScreen(page)).toBe(true);
  await page.screenshot({
    path: `test-results/forgot-password-${testInfo.project.name}.png`,
    fullPage: true,
  });
});

test('chooses a new password from the emailed link', async ({
  page,
}, testInfo) => {
  const posts = await mockApi(page);
  await page.goto(`/reset-password/#token=${token}`);
  await page
    .getByLabel('New password', { exact: true })
    .fill('NewPassword456!');
  await page.getByLabel('Confirm new password').fill('NewPassword456!');
  expect(await fitsScreen(page)).toBe(true);
  await page.screenshot({
    path: `test-results/reset-password-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Change password' }).click();

  await expect(
    page.getByRole('heading', { name: 'Password changed.' }),
  ).toBeVisible();
  expect(posts).toEqual([
    {
      path: '/api/auth/password/reset',
      body: { token, password: 'NewPassword456!' },
    },
  ]);
  expect(new URL(page.url()).hash).toBe('');
});
