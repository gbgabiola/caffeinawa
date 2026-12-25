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
      {
        id: '00000000-0000-4000-8000-000000000001',
        name: 'Oat milk',
        price: 45,
      },
      { id: '00000000-0000-4000-8000-000000000002', name: 'Syrup', price: 25 },
      {
        id: '00000000-0000-4000-8000-000000000003',
        name: 'Espresso shot',
        price: 30,
      },
    ],
  },
};
async function setup(page: Page, pending = false, admin = false) {
  const identity = { ...customer, role: admin ? 'ADMIN' : 'CUSTOMER' };
  const token = [
    Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
      'base64url',
    ),
    Buffer.from(
      JSON.stringify({
        sub: customer.id,
        email: customer.email,
        role: identity.role,
        exp: Math.floor(Date.now() / 1000) + 900,
      }),
    ).toString('base64url'),
    'synthetic-signature',
  ].join('.');
  await page.addInitScript(
    (value) => localStorage.setItem('caffeinawa_access_token', value),
    token,
  );
  let count = 0,
    quantity = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/**', async (route) => {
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
    if (path.endsWith('/auth/me')) body = identity;
    else if (path.endsWith('/site/settings')) body = DEFAULT_SITE_SETTINGS;
    else if (path.endsWith('/store/ordering'))
      body = {
        acceptingOrders: false,
        updatedAt: null,
        paymentMethods: ['cash'],
      };
    else if (path.endsWith('/admin/store/gcash'))
      body = {
        enabled: false,
        accountName: '',
        accountNumber: '',
        qrImage: null,
        updatedAt: null,
      };
    else if (path.endsWith('/menu'))
      body = [
        coffee,
        {
          ...coffee,
          id: 'matcha-browser-test',
          name: 'Matcha Latte',
          category: 'matcha',
        },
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
    await route.fulfill({
      json: body,
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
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

test('keeps native focus inside the popup and restores it after Escape', async ({
  page,
}) => {
  const { card } = await setup(page);
  const trigger = card.getByRole('button', { name: 'Customize' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: coffee.name });
  await expect(dialog).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Tab');
    expect(
      await dialog.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
  }
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(
      await dialog.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
});

test('keeps actions in view, options scrollable and both themes readable', async ({
  page,
}, testInfo) => {
  const { card } = await setup(page);
  await card.getByRole('button', { name: 'Customize' }).click();
  const dialog = page.getByRole('dialog', { name: coffee.name });
  await choose(page);
  await page.getByRole('checkbox', { name: /Oat milk/ }).check();
  await page.getByRole('button', { name: 'Increase quantity' }).click();
  await expect(
    dialog.getByRole('button', { name: 'Add to cart · ₱288.00' }),
  ).toBeEnabled();
  await expect(page.locator('html')).toHaveAttribute(
    'data-theme',
    testInfo.project.use.colorScheme as string,
  );
  const metrics = await dialog.evaluate((element) => {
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
    await dialog
      .getByText('Espresso shot', { exact: true })
      .scrollIntoViewIfNeeded();
    await expect(
      dialog.getByText('Espresso shot', { exact: true }),
    ).toBeInViewport();
    await expect(
      dialog.getByRole('button', { name: 'Add to cart · ₱288.00' }),
    ).toBeInViewport();
    expect(
      await dialog
        .locator('form > div')
        .evaluate((element) => element.scrollTop),
    ).toBeGreaterThan(0);
  }
  await page.screenshot({ path: testInfo.outputPath('customizer.png') });
});

test('dismisses during submission and applies one eventual addition to both cart controls', async ({
  page,
}) => {
  const state = await setup(page, true);
  await state.card.getByRole('button', { name: 'Customize' }).click();
  await choose(page);
  await page.getByRole('button', { name: 'Increase quantity' }).click();
  await page.getByRole('button', { name: /Add to cart/ }).click();
  await expect(page.getByRole('button', { name: 'Adding…' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(
    page.getByRole('searchbox', { name: 'Search the menu' }),
  ).toBeFocused();
  state.release();
  await expect(
    page.getByRole('link', { name: 'Cart, 2 drinks', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'View cart, 2 drinks', exact: true }),
  ).toBeVisible();
  expect(state.count()).toBe(1);
});

test('fits very narrow screens and uses the agreed responsive card columns', async ({
  page,
}) => {
  const { card } = await setup(page);
  for (const width of [320, 430, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    const columns = await card
      .locator('..')
      .evaluate(
        (element) =>
          getComputedStyle(element).gridTemplateColumns.split(' ').length,
      );
    expect(columns).toBe(width < 400 ? 1 : width >= 1024 ? 3 : 2);
    await card.getByRole('button', { name: 'Customize' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const fits = await page.getByRole('dialog').evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return (
        bounds.left >= 0 &&
        bounds.right <= innerWidth &&
        bounds.bottom <= innerHeight
      );
    });
    expect(fits).toBe(true);
    await page.getByRole('button', { name: 'Close customization' }).click();
  }
});

test('shows action feedback without moving disabled controls or passive cards', async ({
  page,
}, testInfo) => {
  const { card } = await setup(page);
  const trigger = card.getByRole('button', { name: 'Customize' });
  await trigger.focus();
  await expect(trigger).toHaveCSS('outline-style', 'solid');
  await expect(card).toHaveCSS('box-shadow', 'none');
  await expect(card).toHaveCSS('cursor', 'auto');
  if (!testInfo.project.use.isMobile) {
    await trigger.hover();
    await expect(trigger).toHaveCSS('filter', 'brightness(0.97)');
    await page.mouse.down();
    await expect(trigger).toHaveCSS('filter', 'brightness(0.94)');
    await expect(trigger).toHaveCSS('scale', 'none');
    await page.mouse.up();
  } else {
    await trigger.click();
  }
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const disabled = dialog.getByRole('button', { name: /Add to cart/ });
  await expect(disabled).toBeDisabled();
  await disabled.hover({ force: true });
  await expect(disabled).toHaveCSS('filter', 'none');
  await expect(disabled).toHaveCSS('scale', 'none');
  if (!testInfo.project.use.isMobile) {
    const label = dialog
      .locator('label')
      .filter({ has: page.getByRole('radio', { name: /12 oz/ }) });
    const border = await label.evaluate(
      (element) => getComputedStyle(element).borderTopColor,
    );
    await label.hover();
    await expect(label).toHaveCSS('box-shadow', 'none');
    await expect(label).not.toHaveCSS('border-top-color', border);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(dialog.getByRole('button', { name: 'Close' })).toHaveCSS(
    'transition-duration',
    '0s',
  );
});

test('gives admin links and buttons the same interaction feedback', async ({
  page,
}, testInfo) => {
  await setup(page, false, true);
  await page.goto('/admin/');
  const link = page.getByRole('link', {
    name: /Check GCash payments and confirm cash/,
  });
  await expect(link).toBeVisible();
  await link.focus();
  await expect(link).toHaveCSS('outline-style', 'solid');
  if (!testInfo.project.use.isMobile) {
    await link.hover();
    await expect(link).toHaveCSS('filter', 'brightness(0.97)');
    await expect(link).toHaveCSS('box-shadow', 'none');
    const button = page.getByRole('button', { name: /Open ordering/ });
    await button.hover();
    await expect(button).toHaveCSS('filter', 'brightness(0.97)');
  }
  const passive = page.getByRole('heading', { name: 'Manage your café' });
  await expect(passive).toHaveCSS('cursor', 'auto');
});

test('gives inputs subtle border feedback and preserves keyboard focus', async ({
  page,
}, testInfo) => {
  await setup(page);
  const input = page.getByRole('searchbox', { name: /Search/ });
  await input.blur();
  const originalBorder = await input.evaluate(
    (element) => getComputedStyle(element).borderTopColor,
  );
  if (!testInfo.project.use.isMobile) {
    await input.hover();
    await expect(input).not.toHaveCSS('border-top-color', originalBorder);
  }
  await input.focus();
  await expect(input).toHaveCSS('outline-style', 'solid');
  await expect(input).not.toHaveCSS('border-top-color', originalBorder);
  await input.fill('Spanish');
  await expect(
    page.getByRole('heading', { name: 'Spanish Latte', exact: true }),
  ).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(input).toHaveCSS('transition-duration', '0s');
});

test('loads Menu styles on navigation instead of preloading them on Home', async ({
  page,
}) => {
  const token = [
    Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
      'base64url',
    ),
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
  await page.addInitScript(
    (value) => localStorage.setItem('caffeinawa_access_token', value),
    token,
  );
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    let body: unknown;
    if (path.endsWith('/auth/me')) body = customer;
    else if (path.includes('/cart'))
      body = {
        id: 'cart-browser-test',
        customerId: customer.id,
        revision: 0,
        total: 0,
        items: [],
      };
    else if (path.endsWith('/site/settings')) body = DEFAULT_SITE_SETTINGS;
    else if (path.endsWith('/menu')) body = [coffee];
    else if (path.endsWith('/store/ordering'))
      body = {
        acceptingOrders: false,
        updatedAt: null,
        paymentMethods: ['cash'],
      };
    else throw new Error(`Unexpected API request: ${path}`);
    await route.fulfill({
      json: body,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization,content-type',
        'Access-Control-Allow-Methods': 'GET,OPTIONS',
      },
    });
  });
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('preloaded using link preload'))
      warnings.push(message.text());
  });
  await page.goto('/');
  await page.getByRole('link', { name: /^Cart/ }).first().waitFor();
  await page.waitForTimeout(6500);
  await expect(page.locator('link[rel="preload"][as="style"]')).toHaveCount(0);
  expect(warnings).toEqual([]);
  await page.locator('main a[href^="/menu"]').first().click();
  await expect(page).toHaveURL(/\/menu\/?$/);
  await page
    .getByRole('button', { name: 'Customize', exact: true })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS('display', 'flex');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
});

test('provides a responsive CMS workspace with a keyboard-accessible mobile drawer', async ({
  page,
}, testInfo) => {
  await setup(page, false, true);
  await page.goto('/admin/');
  await expect(
    page.getByRole('heading', { name: 'Dashboard', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Main navigation' }),
  ).toHaveCount(0);
  await expect(page.locator('footer')).toHaveCount(0);
  await expect(page.getByText('—', { exact: true })).toHaveCount(0);
  await page.screenshot({
    path: `test-results/admin-dashboard-${testInfo.project.name}.png`,
    fullPage: true,
  });
  const mobile = !!testInfo.project.use.isMobile;
  if (mobile) {
    const trigger = page.getByRole('button', { name: 'Open admin navigation' });
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Admin menu' });
    await expect(dialog).toBeVisible();
    await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab');
      expect(
        await dialog.evaluate((element) =>
          element.contains(document.activeElement),
        ),
      ).toBe(true);
    }
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Shift+Tab');
      expect(
        await dialog.evaluate((element) =>
          element.contains(document.activeElement),
        ),
      ).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
    await trigger.click();
    await page
      .getByRole('dialog')
      .getByRole('link', { name: 'Site details', exact: true })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  } else {
    const sidebar = page.getByRole('complementary', {
      name: 'Workspace sidebar',
    });
    await expect(
      sidebar.getByRole('link', { name: 'Dashboard' }),
    ).toHaveAttribute('aria-current', 'page');
    await sidebar
      .getByRole('link', { name: 'Site details', exact: true })
      .click();
  }
  await expect(
    page.getByRole('heading', { name: 'Site details', exact: true }),
  ).toBeVisible();
  for (const name of [
    'Homepage',
    'Contact & hours',
    'Social profiles',
    'Facebook posts',
  ]) {
    await expect(page.getByRole('region', { name, exact: true })).toBeVisible();
  }
  await expect(
    page.getByRole('button', { name: 'Save details' }),
  ).toBeDisabled();
  await page
    .getByLabel('Homepage heading', { exact: true })
    .fill('Fresh coffee, good company');
  await expect(
    page.getByRole('button', { name: 'Save details' }),
  ).toBeEnabled();
  await page.getByRole('button', { name: 'Cancel changes' }).click();
  await expect(
    page.getByLabel('Homepage heading', { exact: true }),
  ).toHaveValue(DEFAULT_SITE_SETTINGS.homeTitle);
  if (mobile) await page.setViewportSize({ width: 320, height: 740 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `test-results/admin-${testInfo.project.name}.png`,
    fullPage: true,
  });
});
