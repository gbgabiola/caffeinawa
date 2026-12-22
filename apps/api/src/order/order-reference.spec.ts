import { describe, expect, it } from 'vitest';

import { orderIdPrefix } from './order-reference.js';

describe('orderIdPrefix', () => {
  it.each([
    ['3F9A12BC', '3f9a12bc'],
    ['3f9a12bc', '3f9a12bc'],
    [
      '3F9A12BC-7D4E-4C1A-9B2F-0A1B2C3D4E5F',
      '3f9a12bc-7d4e-4c1a-9b2f-0a1b2c3d4e5f',
    ],
  ])('reads %s as an order ID prefix', (search, prefix) => {
    expect(orderIdPrefix(search)).toBe(prefix);
  });

  it.each([
    'Abe',
    'Ed',
    '3F9A12B',
    '3F9A12BCD',
    'ana@example.test',
    '3F9A_2BC',
  ])('does not read %s as an order reference', (search) => {
    expect(orderIdPrefix(search)).toBeNull();
  });
});
