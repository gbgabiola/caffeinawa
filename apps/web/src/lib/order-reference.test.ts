import { describe, expect, it } from 'vitest';

import { orderReference } from './order-reference';

describe('orderReference', () => {
  it('shortens an order ID to its first eight characters', () => {
    expect(orderReference('3f9a12bc-7d4e-4c1a-9b2f-0a1b2c3d4e5f')).toBe(
      '3F9A12BC',
    );
  });

  it.each([
    'order-1',
    '3f9a12bc',
    '3f9a12bc-7d4e-4c1a-9b2f-0a1b2c3d4e5f-x',
    '',
  ])('shows %j unchanged because it is not an order ID', (value) => {
    expect(orderReference(value)).toBe(value);
  });
});
