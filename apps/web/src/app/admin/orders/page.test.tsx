import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AdminOrder } from '@caffeinawa/types';

import { ADMIN_ORDERS_REFRESH_MS } from '@/lib/admin-queries';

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
  id: '3f9a12bc-7d4e-4c1a-9b2f-0a1b2c3d4e5f',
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
  screen.findByRole('combobox', {
    name: "Update status for Ana Cruz's order 3F9A12BC",
  });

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
      '3f9a12bc-7d4e-4c1a-9b2f-0a1b2c3d4e5f',
      'preparing',
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the order when the cancellation is not confirmed', async () => {
    renderPage();
    const control = await statusControl();

    await userEvent.selectOptions(control, 'cancelled');

    const dialog = screen.getByRole('dialog', { name: 'Cancel this order?' });
    expect(dialog).toHaveAccessibleDescription(
      /Ana Cruz’s ₱150\.00 order \(3F9A12BC\)/,
    );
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
      '3f9a12bc-7d4e-4c1a-9b2f-0a1b2c3d4e5f',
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

describe('AdminOrdersPage automatic refresh', () => {
  const newOrder: AdminOrder = {
    ...order,
    id: 'order-2',
    createdAt: '2026-12-01T03:00:00.000Z',
    customer: {
      id: 'customer-2',
      name: 'Ben Reyes',
      email: 'ben@example.test',
    },
  };

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const refresh = () =>
    act(() => vi.advanceTimersByTimeAsync(ADMIN_ORDERS_REFRESH_MS));

  it('shows new orders without a reload until they are marked as seen', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await statusControl();
    expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('New')).not.toBeInTheDocument();

    mocks.get.mockResolvedValue(page([newOrder, order]));
    await refresh();

    // The list and the new-order watch share one request on the default view.
    expect(mocks.get).toHaveBeenCalledTimes(2);
    expect(await screen.findByText('1 new order')).toBeInTheDocument();
    const row = screen.getByRole('row', { name: /Ben Reyes/ });
    expect(within(row).getByText('New')).toBeInTheDocument();
    expect(screen.getAllByText('New')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Mark as seen' }));

    expect(screen.queryByText('New')).not.toBeInTheDocument();
    expect(screen.queryByText('1 new order')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Orders' })).toHaveFocus();
    expect(row).toBeInTheDocument();
  });

  it('reports new orders while a filter hides them and can show them', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let all = [order];
    mocks.get.mockImplementation(
      async (_token: string, query: { status?: string }) =>
        page(
          all.filter(({ status }) => !query.status || status === query.status),
        ),
    );
    renderPage();
    await statusControl();
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Status' }),
      'confirmed',
    );

    all = [{ ...newOrder, status: 'pending' }, order];
    await refresh();

    expect(await screen.findByText('1 new order')).toBeInTheDocument();
    expect(screen.queryByText('Ben Reyes')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show new orders' }));

    expect(await screen.findByText('Ben Reyes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark as seen' })).toHaveFocus();
  });

  it('keeps the orders on screen when a refresh fails, then recovers', async () => {
    renderPage();
    await statusControl();

    mocks.get.mockRejectedValue(new Error('Unavailable'));
    await refresh();

    expect(await screen.findByText(/may be out of date/)).toBeInTheDocument();
    expect(screen.getByText('Ana Cruz')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    mocks.get.mockResolvedValue(page([order]));
    await refresh();

    await waitFor(() =>
      expect(screen.queryByText(/may be out of date/)).not.toBeInTheDocument(),
    );
  });

  it('stops refreshing while the tab is hidden', async () => {
    renderPage();
    await statusControl();
    focusManager.setFocused(false);

    await refresh();
    expect(mocks.get).toHaveBeenCalledTimes(1);

    act(() => focusManager.setFocused(true));
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2));
    focusManager.setFocused(undefined);
  });
});
