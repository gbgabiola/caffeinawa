import { afterEach, describe, expect, it, vi } from 'vitest';

import { PrismaService } from '../database/prisma.service.js';
import { StoreService } from './store.service.js';

function createHarness(gcash = false) {
  const settings = {
    id: 'main',
    acceptingOrders: true,
    updatedAt: new Date('2026-10-31T00:00:00.000Z'),
  };

  const prisma = {
    storeSettings: {
      findUnique: vi.fn().mockResolvedValue(settings),
      upsert: vi.fn().mockResolvedValue(settings),
    },
    gcashSettings: {
      findFirst: vi.fn().mockResolvedValue(gcash ? { id: 'main' } : null),
    },
  };

  return new StoreService(prisma as unknown as PrismaService);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('StoreService payment capabilities', () => {
  it.each([
    { enabled: 'false', gcash: false, methods: ['cash'] },
    { enabled: 'true', gcash: false, methods: ['cash', 'paymongo'] },
    { enabled: 'false', gcash: true, methods: ['cash', 'gcash'] },
    { enabled: 'true', gcash: true, methods: ['cash', 'gcash', 'paymongo'] },
  ])(
    'returns matching GET and PATCH capabilities when enabled=$enabled and gcash=$gcash',
    async ({ enabled, gcash, methods }) => {
      vi.stubEnv('PAYMONGO_ENABLED', enabled);

      const service = createHarness(gcash);

      expect((await service.getOrdering()).paymentMethods).toEqual(methods);
      expect((await service.setOrdering(true)).paymentMethods).toEqual(methods);
    },
  );

  it('keeps existing payment methods available when ordering is closed', async () => {
    vi.stubEnv('PAYMONGO_ENABLED', 'true');

    const prisma = {
      storeSettings: {
        findUnique: vi.fn().mockResolvedValue({
          acceptingOrders: false,
          updatedAt: new Date('2026-10-31T00:00:00.000Z'),
        }),
      },
      gcashSettings: { findFirst: vi.fn().mockResolvedValue(null) },
    };

    const service = new StoreService(prisma as unknown as PrismaService);

    expect(await service.getOrdering()).toMatchObject({
      acceptingOrders: false,
      paymentMethods: ['cash', 'paymongo'],
    });
  });
});
