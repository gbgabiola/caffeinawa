import { expect, test } from '@playwright/test';

test('gives shared links a title, address and picture', async ({ request }) => {
  const html = await (await request.get('/menu/')).text();
  const tag = (property: string) =>
    html.match(new RegExp(`property="${property}" content="([^"]*)"`))?.[1];

  expect(tag('og:title')).toBe('Menu | Caffeinawa');
  expect(tag('og:url')).toBe('https://caffeinawa.pages.dev/menu/');
  expect(html).toContain('name="twitter:card" content="summary_large_image"');

  const image = new URL(tag('og:image')!);
  expect(image.origin).toBe('https://caffeinawa.pages.dev');
  const response = await request.get(image.pathname);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe('image/jpeg');
});
