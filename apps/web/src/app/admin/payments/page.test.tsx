import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AdminPayment } from '@caffeinawa/types';

import AdminPaymentsPage from './page';

// Render as a device outside the Philippines, before the page creates formatters.
const originalTimeZone = vi.hoisted(() => {
  const value = process.env.TZ;
  process.env.TZ = 'America/New_York';
  return value;
});
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  markPaid: vi.fn(),
}));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({ accessToken: 'admin-token' }),
}));
vi.mock('@/lib/api/admin-payments', () => ({
  getAdminPayments: mocks.get,
  markAdminPaymentAsPaid: mocks.markPaid,
}));

const payment: AdminPayment = {
  id: 'payment-1',
  orderId: '3f9a12bc-7d4e-4c1a-9b2f-0a1b2c3d4e5f',
  provider: 'cash',
  amount: 150,
  currency: 'PHP',
  status: 'pending',
  createdAt: '2026-12-01T02:00:00.000Z',
  updatedAt: '2026-12-01T02:00:00.000Z',
  order: {
    customer: { id: 'customer-1', name: 'Ana Cruz', email: 'ana@example.test' },
    items: [{ coffeeName: 'Latte · 12 oz · Hot', quantity: 1, unitPrice: 150 }],
  },
};
const page = (data: AdminPayment[]) => ({
  data,
  meta: { page: 1, pageSize: 10, total: data.length, totalPages: 1 },
});

afterAll(() => {
  if (originalTimeZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimeZone;
});
beforeEach(() => {
  mocks.get.mockResolvedValue(page([payment]));
  mocks.markPaid.mockResolvedValue({ ...payment, status: 'paid' });
});

describe('AdminPaymentsPage', () => {
  it('marks cached orders and customers stale after settling a cash payment', async () => {
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    const ordersKey = [
      'admin',
      'orders',
      { page: 1, pageSize: 10, search: '', status: '' },
    ];
    const customersKey = [
      'admin',
      'customers',
      { page: 1, pageSize: 10, search: '' },
    ];
    client.setQueryData(ordersKey, {
      data: [],
      meta: { page: 1, pageSize: 10, total: 0, totalPages: 1 },
    });
    client.setQueryData(customersKey, {
      data: [],
      meta: { page: 1, pageSize: 10, total: 0, totalPages: 1 },
    });
    render(
      <QueryClientProvider client={client}>
        <AdminPaymentsPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('3F9A12BC')).toBeInTheDocument();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Mark as paid' }),
    );

    expect(mocks.markPaid).toHaveBeenCalledWith('admin-token', 'payment-1');
    await waitFor(() =>
      expect(client.getQueryState(ordersKey)?.isInvalidated).toBe(true),
    );
    expect(client.getQueryState(customersKey)?.isInvalidated).toBe(true);
    expect(mocks.get).toHaveBeenCalledTimes(2);
  });

  it('shows payment times in Philippine time on devices in other time zones', async () => {
    mocks.get.mockResolvedValue(
      page([
        { ...payment, status: 'paid', paidAt: '2026-12-01T16:30:00.000Z' },
      ]),
    );
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <AdminPaymentsPage />
      </QueryClientProvider>,
    );

    // 02:00 and 16:30 UTC are 10:00 AM on Dec 1 and 12:30 AM on Dec 2 in Manila.
    expect(
      await screen.findByText(/Created Dec 1, 2026, 10:00\sAM/),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Dec 2, 2026, 12:30\sAM$/)).toBeInTheDocument();
  });
});
