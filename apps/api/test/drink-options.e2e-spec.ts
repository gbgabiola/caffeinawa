import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { CartService } from '../src/cart/cart.service.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { OrderService } from '../src/order/order.service.js';
import { assertTestDatabaseEnvironment } from './database-environment.js';
const addon = '00000000-0000-4000-8000-000000000003';
const options = {
  price12oz: 99.1,
  price22oz: 129.2,
  temperatures: ['cold'],
  addOns: [{ id: addon, name: 'Oat milk', price: 25.25 }],
};
const small = {
  size: '12oz' as const,
  temperature: 'cold' as const,
  addOnIds: [],
};
const large = {
  size: '22oz' as const,
  temperature: 'cold' as const,
  addOnIds: [addon],
};
describe('Configured drinks (database)', () => {
  let app: INestApplication,
    db: PrismaService,
    service: CartService,
    customerId: string,
    coffeeId: string,
    previousOpen: boolean;
  beforeAll(async () => {
    assertTestDatabaseEnvironment();
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    db = app.get(PrismaService);
    service = app.get(CartService);
    previousOpen = (
      await db.storeSettings.findUniqueOrThrow({ where: { id: 'main' } })
    ).acceptingOrders;
    await db.storeSettings.update({
      where: { id: 'main' },
      data: { acceptingOrders: true },
    });
    customerId = (
      await db.customer.create({
        data: {
          name: 'Drink test',
          email: `drink-${randomUUID()}@example.test`,
        },
      })
    ).id;
    coffeeId = (
      await db.coffee.create({
        data: {
          name: 'Drink options test',
          description: 'Synthetic fixture',
          category: 'coffee',
          price: 99.1,
          options,
        },
      })
    ).id;
  });
  beforeEach(async () => {
    await service.clear(customerId);
    await db.coffee.update({
      where: { id: coffeeId },
      data: { options, name: 'Drink options test' },
    });
  });
  afterAll(async () => {
    try {
      if (db) {
        if (customerId) {
          await db.payment.deleteMany({ where: { order: { customerId } } });
          await db.order.deleteMany({ where: { customerId } });
          await db.customer.delete({ where: { id: customerId } });
        }
        if (coffeeId) await db.coffee.delete({ where: { id: coffeeId } });
        if (previousOpen !== undefined)
          await db.storeSettings.update({
            where: { id: 'main' },
            data: { acceptingOrders: previousOpen },
          });
      }
    } finally {
      await app?.close();
    }
  });
  it('serializes additions across sizes under one per-drink quantity limit', async () => {
    await Promise.all([
      service.addItem(customerId, { coffeeId, quantity: 48, selection: small }),
      service.addItem(customerId, { coffeeId, quantity: 51, selection: large }),
    ]);
    const cart = await service.findOne(customerId);
    expect(cart.items).toHaveLength(2);
    expect(cart.items.reduce((sum, i) => sum + i.quantity, 0)).toBe(99);
    await expect(
      service.addItem(customerId, { coffeeId, quantity: 1, selection: small }),
    ).rejects.toThrow('Quantity');
    expect((await service.findOne(customerId)).revision).toBe(cart.revision);
    await expect(
      service.updateItem(customerId, cart.items[0].id, {
        quantity: cart.items[0].quantity + 1,
      }),
    ).rejects.toThrow('Quantity');
  });
  it('merges identical selections, preserves exact prices and snapshots options through replay', async () => {
    await Promise.all([
      service.addItem(customerId, { coffeeId, quantity: 1, selection: large }),
      service.addItem(customerId, { coffeeId, quantity: 2, selection: large }),
    ]);
    const cart = await service.findOne(customerId);
    expect(cart.items).toHaveLength(1);
    expect(cart.total).toBe(463.35);
    expect(cart.items[0].unitPrice).toBe(154.45);
    expect(cart.items[0].coffee.price).toBe(99.1);
    const key = randomUUID();
    const result = await service.checkout(
      customerId,
      'cash',
      key,
      cart.revision,
    );
    const order = 'order' in result ? result.order : result;
    expect(order.total).toBe(463.35);
    expect(order.items[0].drink).toMatchObject({
      size: '22oz',
      temperature: 'cold',
      addOns: [{ name: 'Oat milk', price: 25.25 }],
    });
    await db.coffee.update({
      where: { id: coffeeId },
      data: {
        name: 'Changed after order',
        options: { ...options, price22oz: 999, addOns: [] },
      },
    });
    const historical = await app
      .get(OrderService)
      .findOneByCustomer(order.id, customerId);
    expect(historical.items[0].drink?.name).toBe('Drink options test');
    expect(historical.total).toBe(463.35);
    expect(
      await service.checkout(customerId, 'cash', key, cart.revision),
    ).toMatchObject({
      checkoutReplayed: true,
      order: { id: order.id, total: 463.35 },
    });
    expect(await db.payment.count({ where: { orderId: order.id } })).toBe(1);
  });
  it('rejects unavailable temperatures and add-ons without changing the cart', async () => {
    const before = await service.findOne(customerId);
    await expect(
      service.addItem(customerId, {
        coffeeId,
        quantity: 1,
        selection: { ...small, temperature: 'hot' },
      }),
    ).rejects.toThrow();
    await expect(
      service.addItem(customerId, {
        coffeeId,
        quantity: 1,
        selection: { ...small, addOnIds: [randomUUID()] },
      }),
    ).rejects.toThrow();
    expect(await service.findOne(customerId)).toEqual(before);
  });
  it('retains legacy cart rows and refuses checkout until choices are supplied', async () => {
    const cart = await service.findOne(customerId);
    await db.cartItem.create({
      data: { cartId: cart.id, coffeeId, quantity: 1 },
    });
    const legacy = await service.findOne(customerId);
    expect(legacy.items[0]).toMatchObject({
      optionsRequired: true,
      quantity: 1,
    });
    await expect(
      service.checkout(customerId, 'cash', randomUUID(), legacy.revision),
    ).rejects.toThrow('Choose currently available');
    expect((await service.findOne(customerId)).items).toHaveLength(1);
    await service.removeItem(customerId, legacy.items[0].id);
    expect((await service.findOne(customerId)).items).toHaveLength(0);
  });
  it('refuses checkout after an add-on is removed and preserves cart contents', async () => {
    const cart = await service.addItem(customerId, {
      coffeeId,
      quantity: 1,
      selection: large,
    });
    await db.coffee.update({
      where: { id: coffeeId },
      data: { options: { ...options, addOns: [] } },
    });
    await expect(
      service.checkout(customerId, 'cash', randomUUID(), cart.revision),
    ).rejects.toThrow('no longer available');
    expect((await service.findOne(customerId)).items[0].optionsRequired).toBe(
      true,
    );
  });
});
