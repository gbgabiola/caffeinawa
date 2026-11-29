export type DrinkSize = '12oz' | '22oz';
export type DrinkTemperature = 'hot' | 'cold';
export interface DrinkAddOn {
  id: string;
  name: string;
  price: number;
}
export interface DrinkOptions {
  price12oz: number;
  price22oz: number;
  temperatures: DrinkTemperature[];
  addOns: DrinkAddOn[];
}
export interface DrinkSelection {
  size: DrinkSize;
  temperature: DrinkTemperature;
  addOnIds: string[];
}
export interface OrderedDrink {
  name: string;
  size: DrinkSize;
  temperature: DrinkTemperature;
  addOns: DrinkAddOn[];
}
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
export function isDrinkPrice(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= 99999.99 &&
    /^\d+(\.\d{1,2})?$/.test(String(value))
  );
}
export function isDrinkOptions(value: unknown): value is DrinkOptions {
  if (
    !record(value) ||
    Object.keys(value).some(
      (k) => !['price12oz', 'price22oz', 'temperatures', 'addOns'].includes(k),
    )
  )
    return false;
  if (
    !isDrinkPrice(value.price12oz) ||
    !isDrinkPrice(value.price22oz) ||
    !Array.isArray(value.temperatures) ||
    value.temperatures.length < 1 ||
    value.temperatures.length > 2 ||
    value.temperatures.some((t) => t !== 'hot' && t !== 'cold') ||
    new Set(value.temperatures).size !== value.temperatures.length ||
    !Array.isArray(value.addOns) ||
    value.addOns.length > 16
  )
    return false;
  const ids = new Set<string>();
  for (const addon of value.addOns) {
    if (
      !record(addon) ||
      Object.keys(addon).some((k) => !['id', 'name', 'price'].includes(k)) ||
      typeof addon.id !== 'string' ||
      !uuid.test(addon.id) ||
      ids.has(addon.id) ||
      typeof addon.name !== 'string' ||
      addon.name.trim().length < 1 ||
      addon.name.length > 60 ||
      !isDrinkPrice(addon.price)
    )
      return false;
    ids.add(addon.id);
  }
  return true;
}
export function isDrinkSelection(value: unknown): value is DrinkSelection {
  return (
    record(value) &&
    Object.keys(value).every((k) =>
      ['size', 'temperature', 'addOnIds'].includes(k),
    ) &&
    (value.size === '12oz' || value.size === '22oz') &&
    (value.temperature === 'hot' || value.temperature === 'cold') &&
    Array.isArray(value.addOnIds) &&
    value.addOnIds.length <= 16 &&
    value.addOnIds.every((id) => typeof id === 'string' && uuid.test(id)) &&
    new Set(value.addOnIds).size === value.addOnIds.length
  );
}
export function drinkDescription(drink: OrderedDrink): string {
  return `${drink.name} · ${drink.size === '12oz' ? '12 oz' : '22 oz'} · ${drink.temperature === 'hot' ? 'Hot' : 'Cold'}${drink.addOns.length ? ' · ' + drink.addOns.map((a) => a.name).join(', ') : ''}`;
}
