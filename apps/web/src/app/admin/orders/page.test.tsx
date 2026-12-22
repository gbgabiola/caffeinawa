import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AdminOrder } from '@caffeinawa/types';

import AdminOrdersPage from './page';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  update: vi.fn(),
}));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({ accessToken: 'admin-token' }),
}));
vi.mock('@/lib/api/admin-orders', () => ({
  getAdminOrders: mocks.get,
  updateAdminOrder: mocks.update,
}));

const order: AdminOrder = {
  id: 'order-1',
  customerId: 'customer-1',
  status: 'confirmed',
  total: 150,
  createdAt: '2026-12-01T02:00:00.000Z',
  items: [],
  customer: { id: 'customer-1', name: 'Ana Cruz', email: 'ana@example.test' },
};
const page = (data: AdminOrder[]) => ({
  data,
  meta: { page: 1, pageSize: 10, total: data.length, totalPages: 1 },
});

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <AdminOrdersPage />
    </QueryClientProvider>,
  );
}

const statusControl = () =>
  screen.findByRole('combobox', { name: "Update status for Ana Cruz's order" });

beforeEach(() => {
  mocks.get.mockResolvedValue(page([order]));
  mocks.update.mockResolvedValue(order);
});

describe('AdminOrdersPage status changes', () => {
  it('applies a forward status change without a confirmation', async () => {
    renderPage();

    await userEvent.selectOptions(await statusControl(), 'preparing');

    expect(mocks.update).toHaveBeenCalledWith(
      'admin-token',
      'order-1',
      'preparing',
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the order when the cancellation is not confirmed', async () => {
    renderPage();
    const control = await statusControl();

    await userEvent.selectOptions(control, 'cancelled');

    const dialog = screen.getByRole('dialog', { name: 'Cancel this order?' });
    expect(dialog).toHaveAccessibleDescription(/Ana Cruz’s ₱150\.00 order/);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(control).toHaveValue('confirmed');

    const keep = within(dialog).getByRole('button', { name: 'Keep order' });
    expect(keep).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(
      within(dialog).getByRole('button', { name: 'Cancel order' }),
    ).toHaveFocus();
    await userEvent.tab();
    expect(keep).toHaveFocus();

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(control).toHaveFocus();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('cancels the order once confirmed and announces it', async () => {
    renderPage();
    await userEvent.selectOptions(await statusControl(), 'cancelled');
    mocks.get.mockResolvedValue(page([{ ...order, status: 'cancelled' }]));

    await userEvent.click(screen.getByRole('button', { name: 'Cancel order' }));

    const notice = await screen.findByText('Ana Cruz’s order is cancelled.');
    await waitFor(() => expect(notice).toHaveFocus());
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith(
      'admin-token',
      'order-1',
      'cancelled',
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await statusControl()).toBeDisabled();
  });

  it('closes the confirmation and reports a cancellation that fails', async () => {
    mocks.update.mockRejectedValue(new Error('Order status changed.'));
    renderPage();
    await userEvent.selectOptions(await statusControl(), 'cancelled');

    await userEvent.click(screen.getByRole('button', { name: 'Cancel order' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Order status changed.',
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(/is cancelled/)).not.toBeInTheDocument();
  });
});
