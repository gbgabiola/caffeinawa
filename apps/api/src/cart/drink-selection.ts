import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isDrinkOptions, isDrinkSelection } from '@caffeinawa/types';
import type { OrderedDrink } from '@caffeinawa/types';
export function resolveDrink(
  coffee: { name: string; category?: string; options?: unknown },
  selection: unknown,
) {
  if (
    !isDrinkOptions(coffee.options) ||
    !isDrinkSelection(selection) ||
    (coffee.category === 'non_coffee' && selection.addOnIds.length > 0) ||
    !coffee.options.temperatures.includes(selection.temperature)
  )
    throw new ConflictException({
      code: 'CART_OPTIONS_REQUIRED',
      message:
        'Choose currently available size, temperature and add-ons from the menu before checkout.',
    });
  const options = coffee.options;
  const addOns = selection.addOnIds.map((id) =>
    options.addOns.find((a) => a.id === id),
  );
  if (addOns.some((a) => !a))
    throw new ConflictException({
      code: 'CART_OPTIONS_REQUIRED',
      message:
        'A selected add-on is no longer available. Choose this drink again from the menu.',
    });
  const drink: OrderedDrink = {
    name: coffee.name,
    size: selection.size,
    temperature: selection.temperature,
    addOns: addOns.map((a) => ({ ...a! })),
  };
  const unitPrice = drink.addOns.reduce(
    (sum, a) => sum.add(a.price),
    new Prisma.Decimal(
      selection.size === '12oz'
        ? coffee.options.price12oz
        : coffee.options.price22oz,
    ),
  );
  return {
    drink,
    unitPrice,
    selection: { ...selection, addOnIds: [...selection.addOnIds].sort() },
    configurationKey: JSON.stringify([
      selection.size,
      selection.temperature,
      [...selection.addOnIds].sort(),
    ]),
  };
}
