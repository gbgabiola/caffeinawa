import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminCoffeesPage from './page';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  status: vi.fn(),
  upload: vi.fn(),
}));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({ accessToken: 'admin-token' }),
}));
vi.mock('@/lib/api/admin-coffees', () => ({
  getAdminCoffees: mocks.get,
  createAdminCoffee: mocks.create,
  updateAdminCoffee: mocks.update,
  deleteAdminCoffee: mocks.remove,
  getCoffeeImageUploadStatus: mocks.status,
  uploadAdminCoffeeImage: mocks.upload,
}));
const coffee = {
  id: 'coffee-1',
  name: 'Latte',
  description: 'Espresso and milk',
  category: 'coffee',
  price: 120,
  available: true,
};
const createObjectURL = vi.fn(() => 'blob:photo-preview');
const revokeObjectURL = vi.fn();

function show() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <AdminCoffeesPage />
    </QueryClientProvider>,
  );
}
async function fill() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Add Drink' }));
  await user.type(screen.getByLabelText('Name'), 'Latte');
  await user.type(screen.getByLabelText('Description'), 'Espresso and milk');
  await user.type(screen.getByLabelText('Price'), '120');
  return user;
}
beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: createObjectURL,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    value: revokeObjectURL,
  });
  createObjectURL.mockReturnValue('blob:photo-preview');
  mocks.get.mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 10, total: 0, totalPages: 1 },
  });
  mocks.create.mockResolvedValue(coffee);
  mocks.update.mockResolvedValue(coffee);
  mocks.status.mockResolvedValue({ enabled: true });
  mocks.upload.mockResolvedValue({
    imageUrl: 'https://res.cloudinary.com/photo.webp',
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('Admin coffee photo attachment', () => {
  it('previews a file and uploads it only after coffee creation', async () => {
    show();
    const user = await fill();
    const file = new File(['photo'], 'latte.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('Attach photo'), file);
    expect(screen.getByAltText('Coffee photo preview')).toHaveAttribute(
      'src',
      'blob:photo-preview',
    );
    expect(screen.getByLabelText('Image URL')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Create Drink' }));
    await screen.findByText('Drink created successfully.');
    expect(mocks.upload).toHaveBeenCalledWith('admin-token', coffee.id, file);
    expect(mocks.create.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.upload.mock.invocationCallOrder[0],
    );
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:photo-preview');
  });
  it('keeps the committed coffee ID on photo failure and retries without duplicate creation', async () => {
    mocks.upload.mockRejectedValueOnce(new Error('Provider unavailable'));
    show();
    const user = await fill();
    await user.upload(
      screen.getByLabelText('Attach photo'),
      new File(['photo'], 'latte.png', { type: 'image/png' }),
    );
    await user.click(screen.getByRole('button', { name: 'Create Drink' }));
    await screen.findByRole('alert');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Drink saved, but photo upload failed.',
    );
    expect(screen.getByAltText('Coffee photo preview')).toHaveAttribute(
      'src',
      'blob:photo-preview',
    );
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    await screen.findByText('Drink updated successfully.');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Drink updated successfully.',
    );
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledWith(
      'admin-token',
      coffee.id,
      expect.any(Object),
    );
    expect(mocks.upload).toHaveBeenCalledTimes(2);
  });
  it('does not create a coffee if photo uploads are disabled', async () => {
    mocks.status.mockResolvedValue({ enabled: false });
    show();
    const user = await fill();
    await user.upload(
      screen.getByLabelText('Attach photo'),
      new File(['photo'], 'latte.png', { type: 'image/png' }),
    );
    await user.click(screen.getByRole('button', { name: 'Create Drink' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Photo uploads are not configured',
    );
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
  });
  it('preserves URL-only creation without checking upload configuration', async () => {
    show();
    const user = await fill();
    await user.type(
      screen.getByLabelText('Image URL'),
      'https://example.test/latte.jpg',
    );
    await user.click(screen.getByRole('button', { name: 'Create Drink' }));
    await screen.findByText('Drink created successfully.');
    expect(mocks.create).toHaveBeenCalledWith(
      'admin-token',
      expect.objectContaining({ imageUrl: 'https://example.test/latte.jpg' }),
    );
    expect(mocks.status).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
  });
  it('rejects oversized attachments and permits removing a selection', async () => {
    show();
    const user = await fill();
    await user.upload(
      screen.getByLabelText('Attach photo'),
      new File([new Uint8Array(3 * 1024 * 1024 + 1)], 'large.png', {
        type: 'image/png',
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '3 MB or smaller',
    );
    expect(createObjectURL).not.toHaveBeenCalled();
    await user.upload(
      screen.getByLabelText('Attach photo'),
      new File(['photo'], 'small.png', { type: 'image/png' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Remove selected photo' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByAltText('Coffee photo preview'),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText('Image URL')).toBeEnabled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:photo-preview');
  });
  it('saves independently configured size prices, temperatures and add-ons', async () => {
    show();
    const user = await fill();
    await user.click(
      screen.getByRole('button', { name: 'Configure drink options' }),
    );
    await user.type(screen.getByLabelText('22 oz price'), '150');
    await user.click(screen.getByRole('checkbox', { name: 'Cold' }));
    await user.click(screen.getByRole('button', { name: 'Add an add-on' }));
    await user.type(screen.getByLabelText('Add-on 1 name'), 'Oat milk');
    const prices = screen.getAllByLabelText('Price');
    await user.type(prices[prices.length - 1], '25');
    await user.click(screen.getByRole('button', { name: 'Create Drink' }));
    await screen.findByText('Drink created successfully.');
    expect(mocks.create).toHaveBeenCalledWith(
      'admin-token',
      expect.objectContaining({
        options: {
          price12oz: 120,
          price22oz: 150,
          temperatures: ['cold'],
          addOns: [{ id: expect.any(String), name: 'Oat milk', price: 25 }],
        },
      }),
    );
  });
  it('requires complete options before saving a configured drink', async () => {
    show();
    const user = await fill();
    await user.click(
      screen.getByRole('button', { name: 'Configure drink options' }),
    );
    await user.click(screen.getByRole('button', { name: 'Create Drink' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Set both size prices',
    );
    expect(mocks.create).not.toHaveBeenCalled();
  });
});

describe('Admin drink categories', () => {
  it('shows readable category labels while submitting internal values', async () => {
    show();
    const user = await fill();
    const category = screen.getByLabelText('Category', {
      selector: '#coffee-category',
    });
    expect(category).toHaveDisplayValue('Coffee');
    await user.selectOptions(category, 'non_coffee');
    expect(category).toHaveDisplayValue('Non-coffee');
    await user.click(screen.getByRole('button', { name: 'Create Drink' }));
    await waitFor(() =>
      expect(mocks.create).toHaveBeenCalledWith(
        'admin-token',
        expect.objectContaining({ category: 'non_coffee' }),
      ),
    );
  });
  it('removes add-ons when changing a configured drink to Non-coffee', async () => {
    const options = {
      price12oz: 99,
      price22oz: 129,
      temperatures: ['hot', 'cold'],
      addOns: [
        {
          id: '00000000-0000-4000-8000-000000000001',
          name: 'Syrup',
          price: 25,
        },
      ],
    };
    mocks.get.mockResolvedValue({
      data: [{ ...coffee, options }],
      meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
    });
    show();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Add-on 1 name')).toHaveValue('Syrup');
    await user.selectOptions(
      screen.getByLabelText('Category', { selector: '#coffee-category' }),
      'non_coffee',
    );
    expect(screen.queryByLabelText('Add-on 1 name')).not.toBeInTheDocument();
    expect(
      screen.getByText('Add-ons are not available for Non-coffee drinks.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith(
        'admin-token',
        coffee.id,
        expect.objectContaining({
          category: 'non_coffee',
          options: { ...options, addOns: [] },
        }),
      ),
    );
  });
});
