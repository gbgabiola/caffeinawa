import { describe, expect, it } from 'vitest';
import { readCatalog } from '../../prisma/catalog.js';
describe('Official menu reference', () => {
  it('matches every drink and both prices from the approved menu', () => {
    expect(
      readCatalog().map((p) => [
        p.name,
        p.options.price12oz,
        p.options.price22oz,
      ]),
    ).toEqual([
      ['Americano', 69, 89],
      ['Latte', 89, 99],
      ['Cappuccino', 89, 99],
      ['Spanish Latte', 99, 129],
      ['Caramel Macchiato', 99, 129],
      ['Caramel Latte', 99, 129],
      ['Mocha', 99, 129],
      ['Matcha Latte', 99, 119],
      ['Strawberry Matcha', 99, 129],
      ['Dirty Matcha', 99, 129],
      ['Strawberry Delight', 99, 129],
      ['Mango Delight', 99, 129],
      ['Cho-kulit', 99, 119],
    ]);
  });
  it('includes the approved availability, add-on prices and licensed Cloudinary photos', () => {
    for (const p of readCatalog()) {
      expect(p.options.temperatures).toEqual(
        ['Strawberry Delight', 'Mango Delight'].includes(p.name)
          ? ['cold']
          : ['hot', 'cold'],
      );
      expect(p.options.addOns.map((a) => [a.name, a.price])).toEqual(
        p.category === 'non_coffee'
          ? []
          : [
              ['Oat milk', 45],
              ['Syrup', 25],
              ['Espresso shot', 30],
            ],
      );
      expect(p.photo.source).toMatch(/^https:\/\/www\.pexels\.com\/photo\//);
      expect(p.photo.license).toBe('https://www.pexels.com/license/');
      expect(p.imageUrl).toContain(
        'res.cloudinary.com/gbgabiola/image/upload/',
      );
    }
  });
});
