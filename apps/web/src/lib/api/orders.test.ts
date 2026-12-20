import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Order } from '@caffeinawa/types';

import { getOrderPage } from './orders';

const order: Order = {
  id: 'order-1',
  customerId: 'customer-1',
  status: 'confirmed',
  total: 150,
  createdAt: '2026-11-01T02:00:00.000Z',
  items: [],
};
afterEach(() => vi.unstubAllGlobals());

describe('getOrderPage', () => {
  it('requests one page of the signed-in customer’s orders', async () => {
    const page = {
      data: [order],
      meta: { page: 2, pageSize: 10, total: 11, totalPages: 2 },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(page), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getOrderPage('token', 2)).resolves.toEqual(page);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/orders\?page=2&pageSize=10$/),
      expect.objectContaining({
        cache: 'no-store',
        headers: { Authorization: 'Bearer token' },
      }),
    );
  });

  it('treats an unpaged order list from an older API as a single page', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify([order, order]), { status: 200 }),
        ),
    );

    await expect(getOrderPage('token', 1)).resolves.toEqual({
      data: [order, order],
      meta: { page: 1, pageSize: 2, total: 2, totalPages: 1 },
    });
  });

  it('reports an expired session', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('', { status: 401 })),
    );

    await expect(getOrderPage('token', 1)).rejects.toThrow(
      'Your session has expired. Please sign in again.',
    );
  });
});
