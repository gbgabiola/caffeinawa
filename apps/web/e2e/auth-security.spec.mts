import { expect, test } from '@playwright/test';
import { DEFAULT_SITE_SETTINGS } from '@caffeinawa/types';

for (const action of ['login', 'register'] as const) {
  test(`${action} requires a challenge and replaces rejected tokens`, async ({
    page,
  }) => {
    let submissions = 0;
    await page.route(
      'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
      (route) =>
        route.fulfill({
          contentType: 'application/javascript',
          body: `
        let current = 0;
        const widgets = new Map();
        window.turnstile = {
          render(container, options) {
            const id = String(++current);
            const button = document.createElement('button');
            button.type = 'button'; button.textContent = 'Complete test security check';
            button.style.width = options.size === 'compact' ? '150px' : '300px';
            button.onclick = () => options.callback('synthetic-token-' + id);
            container.append(button); widgets.set(id, button); return id;
          },
          remove(id) { widgets.get(id)?.remove(); widgets.delete(id); }
        };
      `,
        }),
    );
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
      if (path.endsWith('/auth/security')) {
        await route.fulfill({
          headers,
          json: { enabled: true, siteKey: 'synthetic-public-key' },
        });
        return;
      }
      if (path.endsWith('/site/settings')) {
        await route.fulfill({ headers, json: DEFAULT_SITE_SETTINGS });
        return;
      }
      if (path.endsWith(`/auth/${action}`)) {
        submissions++;
        expect(route.request().postDataJSON().turnstileToken).toBe(
          'synthetic-token-' + submissions,
        );
        await route.fulfill({
          status: 400,
          headers,
          json: { code: 'CAPTCHA_FAILED', message: 'Rejected test token' },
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
    const submit = page.getByRole('button', {
      name: action === 'login' ? 'Sign in' : 'Create account',
      exact: true,
    });
    await expect(submit).toBeDisabled();
    await page
      .getByRole('button', { name: 'Complete test security check' })
      .click();
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(page.locator('form').getByRole('alert')).toContainText(
      'complete the security check',
    );
    await expect(submit).toBeDisabled();
    await page
      .getByRole('button', { name: 'Complete test security check' })
      .click();
    await submit.click();
    await expect.poll(() => submissions).toBe(2);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
