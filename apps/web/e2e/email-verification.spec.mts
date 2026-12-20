import { expect, test } from '@playwright/test';
import { DEFAULT_SITE_SETTINGS } from '@caffeinawa/types';

for (const action of ['login', 'register'] as const) {
  test(`${action} keeps unverified accounts in the verification flow`, async ({
    page,
  }) => {
    let sends = 0;
    await page.route('**/api/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'content-type',
        'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      };
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers });
        return;
      }
      if (path.endsWith('/site/settings')) {
        await route.fulfill({ headers, json: DEFAULT_SITE_SETTINGS });
        return;
      }
      if (path.endsWith('/auth/security')) {
        await route.fulfill({
          headers,
          json: { enabled: false, siteKey: null },
        });
        return;
      }
      if (path.endsWith(`/auth/${action}`)) {
        await route.fulfill({
          headers,
          status: action === 'login' ? 403 : 201,
          json:
            action === 'login'
              ? {
                  code: 'EMAIL_VERIFICATION_REQUIRED',
                  verificationTicket: 'limited-test-ticket',
                }
              : {
                  id: 'customer-test',
                  name: 'Customer',
                  email: 'customer@example.test',
                  verificationTicket: 'limited-test-ticket',
                },
        });
        return;
      }
      if (path.endsWith('/auth/email/request')) {
        sends++;
        expect(route.request().postDataJSON()).toEqual({
          ticket: 'limited-test-ticket',
        });
        await route.fulfill({
          headers,
          status: 201,
          json: { requested: true },
        });
        return;
      }
      await route.abort();
      throw new Error(`Unexpected API request: ${path}`);
    });
    await page.goto(`/${action}/`);
    await page.getByLabel('Email address').fill('customer@example.test');
    await page.getByLabel('Password', { exact: true }).fill('TestPassword123!');
    if (action === 'register') {
      await page.getByLabel('Name', { exact: true }).fill('Customer');
      await page.getByLabel('Confirm password').fill('TestPassword123!');
    }
    await page
      .getByRole('button', {
        name: action === 'login' ? 'Sign in' : 'Create account',
        exact: true,
      })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Verify your email.' }),
    ).toBeVisible();
    expect(sends).toBe(0);
    expect(
      await page.evaluate(() =>
        localStorage.getItem('caffeinawa_access_token'),
      ),
    ).toBeNull();
    await page.getByRole('button', { name: 'Send verification link' }).click();
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: 'Verification email requested' }),
    ).toBeVisible();
    expect(sends).toBe(1);
  });
}

test('requires an explicit confirmation and removes the consumed fragment', async ({
  page,
}) => {
  const token = 'a'.repeat(64);
  let confirmations = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'content-type',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    };
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers });
      return;
    }
    if (path.endsWith('/site/settings')) {
      await route.fulfill({ headers, json: DEFAULT_SITE_SETTINGS });
      return;
    }
    if (path.endsWith('/auth/email/confirm')) {
      confirmations++;
      expect(route.request().method()).toBe('POST');
      expect(route.request().postDataJSON()).toEqual({ token });
      await route.fulfill({ headers, status: 201, json: { verified: true } });
      return;
    }
    await route.abort();
    throw new Error(`Unexpected API request: ${path}`);
  });
  await page.goto('/verify-email/#token=' + token);
  await expect(
    page.getByRole('button', { name: 'Verify email' }),
  ).toBeEnabled();
  expect(confirmations).toBe(0);
  await page.getByRole('button', { name: 'Verify email' }).dblclick();
  await expect(
    page.getByRole('heading', { name: 'Email verified.' }),
  ).toBeVisible();
  expect(confirmations).toBe(1);
  expect(new URL(page.url()).hash).toBe('');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
