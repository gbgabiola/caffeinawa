import { describe, expect, it } from 'vitest';

import { DEFAULT_SITE_SETTINGS } from '@caffeinawa/types';

import { heroImageSource } from './HomeIntro';

describe('heroImageSource', () => {
  it('serves the built-in hero photo as WebP', () => {
    expect(heroImageSource(DEFAULT_SITE_SETTINGS.heroImageUrl)).toBe(
      '/images/menu-hero.webp',
    );
  });

  it('keeps a custom hero image unchanged', () => {
    expect(heroImageSource('https://images.example.test/hero.jpg')).toBe(
      'https://images.example.test/hero.jpg',
    );
  });
});
