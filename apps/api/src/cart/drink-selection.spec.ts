import { describe, expect, it } from 'vitest';
import { resolveDrink } from './drink-selection.js';
const id = '00000000-0000-4000-8000-000000000001';
const coffee = {
  name: 'Test drink',
  options: {
    price12oz: 99.1,
    price22oz: 129.2,
    temperatures: ['cold'],
    addOns: [{ id, name: 'Oat milk', price: 25.25 }],
  },
};
describe('Drink selections', () => {
  it('rejects non-coffee add-ons even when legacy options still list them', () => {
    expect(() =>
      resolveDrink(
        { ...coffee, category: 'non_coffee' },
        { size: '12oz', temperature: 'cold', addOnIds: [id] },
      ),
    ).toThrow();
    expect(
      resolveDrink(
        { ...coffee, category: 'non_coffee' },
        { size: '12oz', temperature: 'cold', addOnIds: [] },
      ).unitPrice.toFixed(2),
    ).toBe('99.10');
  });
  it('prices the chosen size and charges each add-on once per drink with decimal arithmetic', () => {
    const result = resolveDrink(coffee, {
      size: '22oz',
      temperature: 'cold',
      addOnIds: [id],
    });
    expect(result.unitPrice.mul(3).toFixed(2)).toBe('463.35');
    expect(result.drink).toMatchObject({
      name: 'Test drink',
      size: '22oz',
      addOns: [{ name: 'Oat milk', price: 25.25 }],
    });
  });
  it.each([
    undefined,
    { size: '12oz', temperature: 'hot', addOnIds: [] },
    { size: '12oz', temperature: 'cold', addOnIds: [id, id] },
    {
      size: '12oz',
      temperature: 'cold',
      addOnIds: ['00000000-0000-4000-8000-000000000002'],
    },
    { size: '22oz', temperature: 'cold', addOnIds: [], price: 1 },
  ])('rejects missing, unavailable or tampered selections %j', (selection) => {
    expect(() => resolveDrink(coffee, selection)).toThrow();
  });
  it('does not invent options for legacy products', () => {
    expect(() =>
      resolveDrink(
        { name: 'Legacy drink' },
        { size: '12oz', temperature: 'cold', addOnIds: [] },
      ),
    ).toThrow();
  });
  it('snapshots add-on details without retaining a mutable reference', () => {
    const value = structuredClone(coffee);
    const result = resolveDrink(value, {
      size: '12oz',
      temperature: 'cold',
      addOnIds: [id],
    });
    value.options.addOns[0].name = 'Changed';
    expect(result.drink.addOns[0].name).toBe('Oat milk');
  });
  it.each([
    { ...coffee.options, price12oz: -1 },
    { ...coffee.options, price22oz: 1.005 },
    { ...coffee.options, temperatures: [] },
    {
      ...coffee.options,
      addOns: [coffee.options.addOns[0], coffee.options.addOns[0]],
    },
    { ...coffee.options, addOns: [{ ...coffee.options.addOns[0], price: -1 }] },
  ])(
    'rejects invalid stored configuration rather than charging a fallback price',
    (options) => {
      expect(() =>
        resolveDrink(
          { ...coffee, options },
          { size: '12oz', temperature: 'cold', addOnIds: [] },
        ),
      ).toThrow();
    },
  );
});
