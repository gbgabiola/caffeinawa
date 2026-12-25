import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import CheckoutCancelledPage from './cancelled/page';
import CheckoutSuccessPage from './success/page';

const mocks = vi.hoisted(() => ({
  query: 'orderId=order-1',
  useAuth: vi.fn(),
  getOrder: vi.fn(),
  clearResolved: vi.fn(),
}));

vi.mock('@/components/checkout/PaymentRecovery', () => ({
  default: () => null,
}));

vi.mock('@/components/checkout/GcashPayment', () => ({
  default: ({ state }: { state: string }) => <p>GCash panel: {state}</p>,
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(mocks.query),
}));

vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: mocks.useAuth,
}));

vi.mock('@/lib/api/orders', () => ({
  getOrder: mocks.getOrder,
}));

vi.mock('@/lib/checkout-intents', () => ({
  clearResolvedCheckout: mocks.clearResolved,
}));

beforeEach(() => {
  mocks.clearResolved.mockReset().mockResolvedValue(undefined);
  mocks.query = 'orderId=order-1';
  mocks.getOrder.mockReset();

  mocks.useAuth.mockReturnValue({
    customer: { id: 'customer-1' },
    accessToken: 'customer-token',
    isAuthenticated: true,
    isLoading: false,
  });
});

describe('Checkout order results', () => {
  it('shows a short reference but requests the full order ID', async () => {
    const id = '3f9a12bc-7d4e-4c1a-9b2f-0a1b2c3d4e5f';
    mocks.query = `orderId=${id}`;
    mocks.getOrder.mockResolvedValue({
      id,
      customerId: 'customer-1',
      status: 'confirmed',
      total: 300,
    });
    const { unmount } = render(<CheckoutSuccessPage />);

    expect(await screen.findByText('3F9A12BC')).toBeInTheDocument();
    expect(mocks.getOrder).toHaveBeenCalledWith('customer-token', id);
    unmount();

    render(<CheckoutCancelledPage />);

    expect(screen.getByText('3F9A12BC')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Check order status' }),
    ).toHaveAttribute('href', `/checkout/success?orderId=${id}`);
  });

  it('reports a confirmed order without claiming payment was confirmed', async () => {
    mocks.getOrder.mockResolvedValue({
      id: 'order-1',
      customerId: 'customer-1',
      status: 'confirmed',
      total: 300,
    });

    render(<CheckoutSuccessPage />);

    expect(
      await screen.findByRole('heading', {
        name: 'Your order is confirmed.',
      }),
    ).toBeInTheDocument();

    expect(mocks.getOrder).toHaveBeenCalledExactlyOnceWith(
      'customer-token',
      'order-1',
    );

    expect(screen.queryByText('Payment confirmed')).not.toBeInTheDocument();
    expect(mocks.clearResolved).toHaveBeenCalledWith('customer-1', 'order-1');
  });

  it('displays cancellation only when returned by the order API', async () => {
    mocks.getOrder.mockResolvedValue({
      id: 'order-1',
      customerId: 'customer-1',
      status: 'cancelled',
      total: 300,
    });

    render(<CheckoutSuccessPage />);

    expect(
      await screen.findByRole('heading', {
        name: 'This order was cancelled.',
      }),
    ).toBeInTheDocument();

    expect(screen.getByText(/does not confirm a refund/i)).toBeInTheDocument();
  });

  it('follows a GCash payment until the store confirms it', async () => {
    vi.useFakeTimers();
    try {
      const order = (status: string, gcashState: string) => ({
        id: 'order-1',
        customerId: 'customer-1',
        status,
        total: 120,
        contactPhone: '+639171234567',
        payment: { provider: 'gcash', gcashState },
      });
      mocks.getOrder.mockResolvedValue(order('pending', 'checking'));
      render(<CheckoutSuccessPage />);
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(
        screen.getByRole('heading', { name: 'We’re checking your payment.' }),
      ).toBeInTheDocument();
      expect(screen.getByText('GCash panel: checking')).toBeInTheDocument();

      // A failed check is not final while the store is still looking.
      mocks.getOrder.mockRejectedValueOnce(new Error('Unable to load order.'));
      await act(() => vi.advanceTimersByTimeAsync(15_000));
      expect(screen.getByRole('alert')).toBeInTheDocument();

      mocks.getOrder.mockResolvedValue(order('confirmed', 'paid'));
      await act(() => vi.advanceTimersByTimeAsync(15_000));
      expect(
        screen.getByRole('heading', { name: 'Your order is confirmed.' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.queryByText(/GCash panel/)).not.toBeInTheDocument();

      await act(() => vi.advanceTimersByTimeAsync(60_000));
      expect(mocks.getOrder).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('tells customers what to do if a cancelled GCash order was paid', async () => {
    mocks.getOrder.mockResolvedValue({
      id: 'order-1',
      customerId: 'customer-1',
      status: 'cancelled',
      total: 120,
      payment: { provider: 'gcash', gcashState: 'closed' },
    });
    render(<CheckoutSuccessPage />);
    expect(await screen.findByText(/Already sent the money/)).toBeVisible();
  });

  it('requires an order reference before requesting order data', () => {
    mocks.query = '';

    render(<CheckoutSuccessPage />);

    expect(
      screen.getByRole('heading', {
        name: 'Order reference missing',
      }),
    ).toBeInTheDocument();

    expect(mocks.getOrder).not.toHaveBeenCalled();
    expect(mocks.clearResolved).not.toHaveBeenCalled();
  });

  it('does not request private order details when signed out', () => {
    mocks.useAuth.mockReturnValue({
      customer: null,
      accessToken: null,
      isAuthenticated: false,
      isLoading: false,
    });

    render(<CheckoutSuccessPage />);

    expect(
      screen.getByRole('heading', {
        name: 'Sign in to check your order',
      }),
    ).toBeInTheDocument();

    expect(mocks.getOrder).not.toHaveBeenCalled();
    expect(mocks.clearResolved).not.toHaveBeenCalled();
  });

  it('shows order lookup errors', async () => {
    mocks.getOrder.mockRejectedValue(new Error('Unable to load order.'));

    render(<CheckoutSuccessPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load order.',
    );
    expect(mocks.clearResolved).not.toHaveBeenCalled();

    expect(
      screen.getByRole('button', {
        name: 'Refresh order status',
      }),
    ).toBeEnabled();
  });

  it('links cancellation returns to the encoded order-status URL', () => {
    mocks.query = 'orderId=order%2F1%3Fx%3D2';

    render(<CheckoutCancelledPage />);

    expect(
      screen.getByRole('link', {
        name: 'Check order status',
      }),
    ).toHaveAttribute('href', '/checkout/success?orderId=order%2F1%3Fx%3D2');

    expect(
      screen.queryByRole('heading', {
        name: 'This order was cancelled.',
      }),
    ).not.toBeInTheDocument();

    expect(mocks.getOrder).not.toHaveBeenCalled();
    expect(mocks.clearResolved).not.toHaveBeenCalled();
  });

  it('explains checkout failure while displaying the existing pending order', async () => {
    mocks.query = 'orderId=order-1&paymentCheckout=unavailable';

    mocks.getOrder.mockResolvedValue({
      id: 'order-1',
      customerId: 'customer-1',
      status: 'pending',
      total: 300,
    });

    render(<CheckoutSuccessPage />);

    expect(
      await screen.findByRole('heading', {
        name: 'Your order is received.',
      }),
    ).toBeInTheDocument();

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Your order already exists.',
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'does not confirm whether payment completed',
    );
  });
});
