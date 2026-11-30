import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_SITE_SETTINGS } from '@caffeinawa/types';

const customer = {
  id: 'customer-browser-test',
  name: 'Test Customer',
  email: 'browser@example.test',
  role: 'CUSTOMER',
};
const coffee = {
  id: 'drink-browser-test',
  name: 'Spanish Latte',
  description: 'Espresso with creamy, sweet milk.',
  category: 'coffee',
  price: 99,
  available: true,
  imageUrl: '/images/menu-hero.png',
  options: {
    price12oz: 99,
    price22oz: 129,
    temperatures: ['hot', 'cold'],
    addOns: [
      { id: '00000000-0000-4000-8000-000000000001', name: 'Oat milk', price: 45 },
      { id: '00000000-0000-4000-8000-000000000002', name: 'Syrup', price: 25 },
      { id: '00000000-0000-4000-8000-000000000003', name: 'Espresso shot', price: 30 },
    ],
  },
};
async function setup(page: Page, pending = false) {
  const token = [
    Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
    Buffer.from(
      JSON.stringify({
        sub: customer.id,
        email: customer.email,
        role: customer.role,
        exp: Math.floor(Date.now() / 1000) + 900,
      }),
    ).toString('base64url'),
    'synthetic-signature',
  ].join('.');
  await page.addInitScript(value => localStorage.setItem('caffeinawa_access_token', value), token);
  let count = 0,
    quantity = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'authorization,content-type',
          'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
        },
      });
      return;
    }
    let body: unknown;
    if (path.endsWith('/auth/me')) body = customer;
    else if (path.endsWith('/site/settings')) body = DEFAULT_SITE_SETTINGS;
    else if (path.endsWith('/store/ordering'))
      body = { acceptingOrders: false, updatedAt: null, paymentMethods: ['cash'] };
    else if (path.endsWith('/menu'))
      body = [
        coffee,
        { ...coffee, id: 'matcha-browser-test', name: 'Matcha Latte', category: 'matcha' },
        {
          ...coffee,
          id: 'americano-browser-test',
          name: 'Americano',
          price: 69,
          options: { ...coffee.options, price12oz: 69, price22oz: 89 },
        },
      ];
    else if (path.includes('/cart')) {
      if (route.request().method() === 'POST') {
        count++;
        quantity += route.request().postDataJSON().quantity;
        if (pending) await gate;
      }
      body = {
        id: 'cart-browser-test',
        customerId: customer.id,
        revision: count,
        total: quantity * 99,
        items: quantity
          ? [
              {
                id: 'item-browser-test',
                coffeeId: coffee.id,
                quantity,
                subtotal: quantity * 99,
                coffee: { ...coffee, options: null },
              },
            ]
          : [],
      };
    } else {
      await route.abort();
      throw new Error(`Unexpected API request: ${path}`);
    }
    await route.fulfill({ json: body, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await page.goto('/menu/');
  const card = page.locator(`#drink-${coffee.id}`);
  await expect(card.getByRole('button', { name: 'Customize' })).toBeEnabled();
  return { card, release, count: () => count };
}
async function choose(page: Page) {
  await page.getByRole('radio', { name: /12 oz/ }).check();
  await page.getByRole('radio', { name: 'Cold', exact: true }).check();
}

test('keeps native focus inside the popup and restores it after Escape', async ({ page }) => {
  const { card } = await setup(page);
  const trigger = card.getByRole('button', { name: 'Customize' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: coffee.name });
  await expect(dialog).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
  }
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
});

test('keeps actions in view, options scrollable and both themes readable', async ({ page }, testInfo) => {
  const { card } = await setup(page);
  await card.getByRole('button', { name: 'Customize' }).click();
  const dialog = page.getByRole('dialog', { name: coffee.name });
  await choose(page);
  await page.getByRole('checkbox', { name: /Oat milk/ }).check();
  await page.getByRole('button', { name: 'Increase quantity' }).click();
  await expect(dialog.getByRole('button', { name: 'Add to cart · ₱288.00' })).toBeEnabled();
  await expect(page.locator('html')).toHaveAttribute('data-theme', testInfo.project.use.colorScheme as string);
  const metrics = await dialog.evaluate(element => {
    const footer = element.querySelector('footer')!.getBoundingClientRect();
    const content = element.querySelector('form > div')!;
    return {
      footerTop: footer.top,
      footerBottom: footer.bottom,
      height: innerHeight,
      overflow: document.documentElement.scrollWidth > innerWidth,
      contentOverflow: getComputedStyle(content).overflowY,
      background: getComputedStyle(element).backgroundColor,
      color: getComputedStyle(element).color,
    };
  });
  expect(metrics.footerTop).toBeGreaterThanOrEqual(0);
  expect(metrics.footerBottom).toBeLessThanOrEqual(metrics.height);
  expect(metrics.overflow).toBe(false);
  expect(metrics.contentOverflow).toBe('auto');
  expect(metrics.color).not.toBe(metrics.background);
  if ((testInfo.project.use.viewport?.width ?? 1280) < 640) {
    await dialog.getByText('Espresso shot', { exact: true }).scrollIntoViewIfNeeded();
    await expect(dialog.getByText('Espresso shot', { exact: true })).toBeInViewport();
    await expect(dialog.getByRole('button', { name: 'Add to cart · ₱288.00' })).toBeInViewport();
    expect(await dialog.locator('form > div').evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  }
  await page.screenshot({ path: testInfo.outputPath('customizer.png') });
});

test('dismisses during submission and applies one eventual addition to both cart controls', async ({ page }) => {
  const state = await setup(page, true);
  await state.card.getByRole('button', { name: 'Customize' }).click();
  await choose(page);
  await page.getByRole('button', { name: 'Increase quantity' }).click();
  await page.getByRole('button', { name: /Add to cart/ }).click();
  await expect(page.getByRole('button', { name: 'Adding…' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Search the menu' })).toBeFocused();
  state.release();
  await expect(page.getByRole('link', { name: 'Cart, 2 drinks', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View cart, 2 drinks', exact: true })).toBeVisible();
  expect(state.count()).toBe(1);
});

test('fits very narrow screens and uses the agreed responsive card columns', async ({ page }) => {
  const { card } = await setup(page);
  for (const width of [320, 430, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    const columns = await card
      .locator('..')
      .evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length);
    expect(columns).toBe(width < 400 ? 1 : width >= 1024 ? 3 : 2);
    await card.getByRole('button', { name: 'Customize' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const fits = await page.getByRole('dialog').evaluate(element => {
      const bounds = element.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth && bounds.bottom <= innerHeight;
    });
    expect(fits).toBe(true);
    await page.getByRole('button', { name: 'Close customization' }).click();
  }
});
