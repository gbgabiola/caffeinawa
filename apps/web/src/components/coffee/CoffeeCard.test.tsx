import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cart, Coffee } from '@caffeinawa/types';
import { CoffeeCard } from './CoffeeCard';
const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  getCart: vi.fn(),
  addCartItem: vi.fn(),
  auth: {
    customer: { id: 'customer-1' },
    accessToken: 'token',
    isAuthenticated: true,
    isLoading: false,
  },
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => mocks.auth,
}));
vi.mock('@/lib/api/cart', () => ({
  getCart: mocks.getCart,
  addCartItem: mocks.addCartItem,
}));
const addon = '00000000-0000-4000-8000-000000000001';
const coffee: Coffee = {
  id: 'coffee-1',
  name: 'Test Latte',
  description: 'Test drink',
  category: 'coffee',
  price: 99,
  available: true,
  options: {
    price12oz: 99,
    price22oz: 129,
    temperatures: ['hot', 'cold'],
    addOns: [{ id: addon, name: 'Oat milk', price: 25 }],
  },
};
const cart: Cart = {
  id: 'cart-1',
  customerId: 'customer-1',
  revision: 0,
  items: [],
  total: 0,
};
function renderCard(value = coffee) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  return {
    user: userEvent.setup(),
    ...render(
      <QueryClientProvider client={client}>
        <CoffeeCard coffee={value} />
      </QueryClientProvider>,
    ),
  };
}
async function choose() {
  await screen.findByRole('combobox', { name: 'Size for Test Latte' });
  fireEvent.change(screen.getByRole('combobox', { name: 'Size for Test Latte' }), { target: { value: '22oz' } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Temperature for Test Latte' }), { target: { value: 'cold' } });
}
beforeEach(() => {
  mocks.auth.isAuthenticated = true;
  mocks.getCart.mockReset().mockResolvedValue(cart);
  mocks.addCartItem.mockReset().mockResolvedValue(cart);
  mocks.push.mockReset();
});
describe('Configured drink card', () => {
  it('requires size and temperature and sends only the chosen IDs', async () => {
    const { user } = renderCard();
    const button = await screen.findByRole('button', { name: 'Add to cart' });
    expect(button).toBeDisabled();
    await choose();
    await user.click(screen.getByRole('checkbox', { name: /Oat milk/ }));
    await user.click(button);
    await waitFor(() =>
      expect(mocks.addCartItem).toHaveBeenCalledWith('token', 'customer-1', 'coffee-1', 1, {
        size: '22oz',
        temperature: 'cold',
        addOnIds: [addon],
      }),
    );
  });
  it('offers only temperatures enabled for this drink', async () => {
    renderCard({
      ...coffee,
      category: 'non_coffee',
      options: { ...coffee.options!, temperatures: ['cold'] },
    });
    await screen.findByText('Cold only');
    expect(screen.queryByRole('combobox', { name: /Temperature/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Size for Test Latte' }), { target: { value: '12oz' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to cart' }));
    await waitFor(() =>
      expect(mocks.addCartItem).toHaveBeenCalledWith('token', 'customer-1', 'coffee-1', 1, {
        size: '12oz',
        temperature: 'cold',
        addOnIds: [],
      }),
    );
  });
  it('keeps legacy drinks visible without permitting an unconfigured addition', async () => {
    renderCard({ ...coffee, options: null });
    expect(await screen.findByText(/Drink options are being updated/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add to cart' })).not.toBeInTheDocument();
  });
  it('uses the total across configurations to enforce the 99-drink boundary', async () => {
    const line = {
      id: 'line',
      coffeeId: coffee.id,
      coffee: { id: coffee.id, name: coffee.name, price: 99, available: true },
      quantity: 50,
      subtotal: 4950,
    };
    mocks.getCart.mockResolvedValue({
      ...cart,
      items: [line, { ...line, id: 'line-2', quantity: 49 }],
    });
    renderCard();
    await choose();
    expect(screen.getByRole('button', { name: 'Add to cart' })).toBeDisabled();
    expect(screen.getByRole('link', { name: /99 in cart/ })).toBeInTheDocument();
  });
  it('does not repeat a pending addition', async () => {
    let resolve!: (v: Cart) => void;
    mocks.addCartItem.mockImplementation(
      () =>
        new Promise(done => {
          resolve = done;
        }),
    );
    renderCard();
    await choose();
    const button = screen.getByRole('button', { name: 'Add to cart' });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(mocks.addCartItem).toHaveBeenCalledTimes(1));
    await act(async () => resolve(cart));
  });
  it('redirects signed-out visitors without adding a drink', async () => {
    mocks.auth.isAuthenticated = false;
    const { user } = renderCard();
    await user.click(await screen.findByRole('button', { name: 'Sign In' }));
    expect(mocks.push).toHaveBeenCalledWith('/login?next=%2Fmenu');
    expect(mocks.addCartItem).not.toHaveBeenCalled();
  });
  it('retains the photo fallback when an image cannot load', async () => {
    renderCard({ ...coffee, imageUrl: 'https://example.test/coffee.jpg' });
    fireEvent.error(screen.getByRole('img', { name: 'Test Latte' }));
    expect(screen.getByText('Photo unavailable')).toBeInTheDocument();
    await choose();
  });
});
