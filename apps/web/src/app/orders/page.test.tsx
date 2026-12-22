import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Order } from '@caffeinawa/types';

import OrdersPage from './page';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  getOrderPage: vi.fn(),
}));

vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: mocks.useAuth,
}));

vi.mock('@/lib/api/orders', () => ({
  getOrderPage: mocks.getOrderPage,
}));

const order: Order = {
  id: 'order/1',
  customerId: 'customer-1',
  status: 'confirmed',
  total: 300,
  createdAt: '2026-11-01T02:00:00.000Z',
  items: [
    {
      coffeeId: 'coffee-1',
      quantity: 2,
      unitPrice: 150,
    },
  ],
};

function page(data: Order[], current = 1, total = data.length) {
  return {
    data,
    meta: {
      page: current,
      pageSize: 10,
      total,
      totalPages: Math.max(1, Math.ceil(total / 10)),
    },
  };
}

beforeEach(() => {
  mocks.getOrderPage.mockReset().mockResolvedValue(page([order]));

  mocks.useAuth.mockReturnValue({
    customer: { id: 'customer-1' },
    accessToken: 'customer-token',
    isAuthenticated: true,
    isLoading: false,
  });
});

describe('OrdersPage', () => {
  it('requires sign-in without requesting private orders', () => {
    mocks.useAuth.mockReturnValue({
      customer: null,
      accessToken: null,
      isAuthenticated: false,
      isLoading: false,
    });

    render(<OrdersPage />);

    expect(
      screen.getByRole('heading', {
        name: 'Sign in to view your orders',
      }),
    ).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/login?next=%2Forders',
    );

    expect(mocks.getOrderPage).not.toHaveBeenCalled();
  });

  it('waits for authentication before requesting orders', () => {
    mocks.useAuth.mockReturnValue({
      customer: null,
      accessToken: null,
      isAuthenticated: false,
      isLoading: true,
    });

    render(<OrdersPage />);

    expect(screen.getByRole('status')).toHaveTextContent(
      'Checking your session...',
    );

    expect(mocks.getOrderPage).not.toHaveBeenCalled();
  });

  it('loads orders and links to their encoded references', async () => {
    render(<OrdersPage />);

    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading your orders...',
    );

    expect(
      await screen.findByRole('link', {
        name: 'View order order/1',
      }),
    ).toHaveAttribute('href', '/checkout/success?orderId=order%2F1');

    expect(screen.getByText('Confirmed')).toBeInTheDocument();
    expect(screen.getByText('2 drinks')).toBeInTheDocument();
    expect(screen.queryByText('Paid')).not.toBeInTheDocument();

    expect(mocks.getOrderPage).toHaveBeenCalledExactlyOnceWith(
      'customer-token',
      1,
    );
  });

  it('shows a short reference but links with the full order ID', async () => {
    const id = '3f9a12bc-7d4e-4c1a-9b2f-0a1b2c3d4e5f';
    mocks.getOrderPage.mockResolvedValue(page([{ ...order, id }]));
    render(<OrdersPage />);

    expect(
      await screen.findByRole('link', { name: 'View order 3F9A12BC' }),
    ).toHaveAttribute('href', `/checkout/success?orderId=${id}`);
    expect(screen.getByText('3F9A12BC')).toBeInTheDocument();
    expect(screen.queryByText(id)).not.toBeInTheDocument();
  });

  it('shows an empty history', async () => {
    mocks.getOrderPage.mockResolvedValue(page([]));

    render(<OrdersPage />);

    expect(
      await screen.findByRole('heading', {
        name: 'Your first order awaits.',
      }),
    ).toBeInTheDocument();
  });

  it('recovers from a loading error through retry', async () => {
    mocks.getOrderPage
      .mockRejectedValueOnce(new Error('Unable to load your orders.'))
      .mockResolvedValueOnce(page([order]));

    const user = userEvent.setup();

    render(<OrdersPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load your orders.',
    );

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('link', {
        name: 'View order order/1',
      }),
    ).toBeInTheDocument();

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('refreshes the displayed order status', async () => {
    const user = userEvent.setup();

    render(<OrdersPage />);

    await screen.findByText('Confirmed');

    mocks.getOrderPage.mockResolvedValue(page([{ ...order, status: 'ready' }]));

    await user.click(screen.getByRole('button', { name: 'Refresh orders' }));

    expect(await screen.findByText('Ready')).toBeInTheDocument();
    expect(screen.queryByText('Confirmed')).not.toBeInTheDocument();
  });

  it('hides loaded orders immediately when the customer signs out', async () => {
    const { rerender } = render(<OrdersPage />);

    await screen.findByRole('link', {
      name: 'View order order/1',
    });

    mocks.useAuth.mockReturnValue({
      customer: null,
      accessToken: null,
      isAuthenticated: false,
      isLoading: false,
    });

    rerender(<OrdersPage />);

    expect(
      screen.queryByRole('link', {
        name: 'View order order/1',
      }),
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole('heading', {
        name: 'Sign in to view your orders',
      }),
    ).toBeInTheDocument();
  });

  it('shows older orders on request and continues from the first one loaded', async () => {
    const recent = Array.from({ length: 10 }, (_, index) => ({
      ...order,
      id: `recent-${index}`,
    }));
    const older = [
      { ...order, id: 'recent-9' },
      { ...order, id: 'older-1' },
    ];
    mocks.getOrderPage.mockImplementation(
      async (_token: string, current: number) =>
        current === 1 ? page(recent, 1, 12) : page(older, 2, 12),
    );
    const user = userEvent.setup();

    render(<OrdersPage />);

    expect(
      await screen.findByText('Showing 10 of 12 orders'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show older orders' }));

    // The order shifted onto page two by a newer order is not shown twice.
    expect(
      await screen.findByRole('link', { name: 'View order older-1' }),
    ).toHaveFocus();
    expect(
      screen.getAllByRole('link', { name: 'View order recent-9' }),
    ).toHaveLength(1);
    expect(
      screen.queryByRole('button', { name: 'Show older orders' }),
    ).not.toBeInTheDocument();
    expect(mocks.getOrderPage).toHaveBeenLastCalledWith('customer-token', 2);
  });

  it('keeps loaded orders when older orders fail to load', async () => {
    mocks.getOrderPage
      .mockResolvedValueOnce(page([order], 1, 11))
      .mockRejectedValueOnce(new Error('Unable to load your orders.'));
    const user = userEvent.setup();

    render(<OrdersPage />);

    await user.click(
      await screen.findByRole('button', { name: 'Show older orders' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load your orders.',
    );
    expect(
      screen.getByRole('link', { name: 'View order order/1' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Show older orders' }),
    ).toBeEnabled();
  });
});
