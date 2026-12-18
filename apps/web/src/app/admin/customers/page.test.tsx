import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AdminCustomer } from '@caffeinawa/types';

import AdminCustomersPage from './page';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  update: vi.fn(),
}));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({ accessToken: 'admin-token', customer: { id: 'admin-1', role: 'ADMIN' } }),
}));
vi.mock('@/lib/api/admin-customers', () => ({
  getAdminCustomers: mocks.get,
  updateAdminCustomer: mocks.update,
}));

const customer: AdminCustomer = {
  id: 'customer-1',
  name: 'Ana Cruz',
  email: 'ana@example.test',
  role: 'CUSTOMER',
};

function show() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <AdminCustomersPage />
    </QueryClientProvider>,
  );
}
async function rename(name: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Edit' }));
  const input = screen.getByLabelText('Customer name');
  await user.clear(input);
  await user.type(input, name);
  await user.click(screen.getByRole('button', { name: 'Save' }));
}

beforeEach(() => {
  mocks.get.mockResolvedValue({
    data: [customer],
    meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
  });
});

describe('AdminCustomersPage save feedback', () => {
  it('announces a successful save through a persistent status region', async () => {
    mocks.update.mockResolvedValue({ ...customer, name: 'Ana Reyes' });
    show();
    const region = screen.getByRole('status');
    expect(region).toBeEmptyDOMElement();

    await rename('Ana Reyes');

    expect(await screen.findByText('Customer updated successfully.')).toBeInTheDocument();
    expect(region).toHaveTextContent('Customer updated successfully.');
    expect(mocks.update).toHaveBeenCalledWith('admin-token', 'customer-1', {
      name: 'Ana Reyes',
      email: 'ana@example.test',
    });
  });

  it('announces a failed save as an alert and keeps the edit open', async () => {
    mocks.update.mockRejectedValue(new Error('Email is already in use.'));
    show();

    await rename('Ana Reyes');

    expect(await screen.findByRole('alert')).toHaveTextContent('Email is already in use.');
    expect(screen.getByLabelText('Customer name')).toHaveValue('Ana Reyes');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
