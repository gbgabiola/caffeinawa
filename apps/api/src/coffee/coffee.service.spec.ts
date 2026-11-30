import { describe, expect, it, vi } from 'vitest';
import { Prisma, CoffeeCategory } from '@prisma/client';
import { PrismaService } from '../database/prisma.service.js';
import { CoffeeService } from './coffee.service.js';

describe('Coffee image metadata during detail updates', () => {
  const imageUrl = 'https://example.test/managed.webp';
  const coffee = {
    id: 'coffee-id',
    name: 'Latte',
    description: 'Coffee',
    category: CoffeeCategory.latte,
    price: new Prisma.Decimal(120),
    available: true,
    imageUrl,
    imagePublicId: 'managed-photo',
  };

  it('leaves photo fields untouched when the submitted URL is unchanged', async () => {
    const prisma = {
      coffee: {
        findUnique: vi.fn().mockResolvedValue(coffee),
        update: vi.fn().mockResolvedValue(coffee),
      },
    };
    const service = new CoffeeService(prisma as unknown as PrismaService);
    await service.update(coffee.id, { name: 'New name', imageUrl });
    expect(prisma.coffee.update).toHaveBeenCalledWith({
      where: { id: coffee.id },
      data: { name: 'New name' },
    });
  });

  it('clears managed metadata when replacing the URL', async () => {
    const prisma = {
      coffee: {
        findUnique: vi.fn().mockResolvedValue(coffee),
        update: vi.fn().mockResolvedValue(coffee),
      },
    };
    const service = new CoffeeService(prisma as unknown as PrismaService);
    await service.update(coffee.id, {
      imageUrl: 'https://example.test/external.jpg',
    });
    expect(prisma.coffee.update).toHaveBeenCalledWith({
      where: { id: coffee.id },
      data: {
        imageUrl: 'https://example.test/external.jpg',
        imagePublicId: null,
      },
    });
  });
});

describe('Non-coffee add-on configuration', () => {
  const options = {
    price12oz: 99,
    price22oz: 129,
    temperatures: ['cold'],
    addOns: [
      { id: '00000000-0000-4000-8000-000000000001', name: 'Syrup', price: 25 },
    ],
  } as const;
  it('rejects direct creation with add-ons for Non-coffee', async () => {
    const create = vi.fn();
    const service = new CoffeeService({
      coffee: { create },
    } as unknown as PrismaService);
    await expect(
      service.create({
        name: 'Fruit',
        description: 'Fruit',
        price: 99,
        category: 'non_coffee',
        options: structuredClone(options),
      } as never),
    ).rejects.toThrow('Add-ons are not available');
    expect(create).not.toHaveBeenCalled();
  });
  it('requires removing existing add-ons when changing to Non-coffee', async () => {
    const update = vi.fn();
    const service = new CoffeeService({
      coffee: {
        findUnique: vi
          .fn()
          .mockResolvedValue({
            id: 'coffee',
            name: 'Latte',
            description: '',
            category: 'coffee',
            price: new Prisma.Decimal(99),
            imageUrl: null,
            available: true,
            options,
          }),
        update,
      },
    } as unknown as PrismaService);
    await expect(
      service.update('coffee', { category: 'non_coffee' }),
    ).rejects.toThrow('Remove add-ons');
    expect(update).not.toHaveBeenCalled();
  });
});
