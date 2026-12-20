import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type { Cart, Coffee } from '@caffeinawa/types';
import { CoffeeCard } from './CoffeeCard';
import { CartSummaryProvider, useCartCount } from './CartSummaryProvider';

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
  description: 'Espresso with milk.',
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
const empty: Cart = {
  id: 'cart-1',
  customerId: 'customer-1',
  revision: 0,
  items: [],
  total: 0,
};
function cartAt(quantities: number[], revision = 1): Cart {
  return {
    ...empty,
    revision,
    items: quantities.map((quantity, i) => ({
      id: `line-${i}`,
      coffeeId: coffee.id,
      quantity,
      subtotal: quantity * 99,
      coffee: { id: coffee.id, name: coffee.name, price: 99, available: true },
    })),
  };
}
const methods = {
  showModal: Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    'showModal',
  ),
  close: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close'),
};
beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    },
  });
});
afterAll(() => {
  for (const name of ['showModal', 'close'] as const) {
    const descriptor = methods[name];
    if (descriptor)
      Object.defineProperty(HTMLDialogElement.prototype, name, descriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, name);
  }
});
function Count() {
  return (
    <output aria-label="Shared cart count">
      {useCartCount() ?? 'unknown'}
    </output>
  );
}
function renderCard(value = coffee, sharedCount = false) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  const content = (
    <>
      <input id="menu-search" aria-label="Search menu" />
      <CoffeeCard coffee={value} />
    </>
  );
  return {
    client,
    user: userEvent.setup(),
    ...render(
      <QueryClientProvider client={client}>
        {sharedCount ? (
          <CartSummaryProvider>
            <Count />
            {content}
          </CartSummaryProvider>
        ) : (
          content
        )}
      </QueryClientProvider>,
    ),
  };
}
async function open(user: ReturnType<typeof userEvent.setup>) {
  const button = await screen.findByRole('button', { name: 'Customize' });
  await waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
  return screen.getByRole('dialog', { name: coffee.name });
}
async function choose(
  user: ReturnType<typeof userEvent.setup>,
  size = '22 oz',
) {
  await user.click(screen.getByRole('radio', { name: new RegExp(size) }));
  const cold = screen.queryByRole('radio', { name: 'Cold' });
  if (cold) await user.click(cold);
}
beforeEach(() => {
  mocks.auth.isAuthenticated = true;
  mocks.auth.isLoading = false;
  mocks.getCart.mockReset().mockResolvedValue(empty);
  mocks.addCartItem
    .mockReset()
    .mockImplementation(async (_token, _customer, _coffee, quantity) =>
      cartAt([quantity]),
    );
  mocks.push.mockReset();
});
describe('Menu drink customization', () => {
  it('keeps description and option controls out of the browsing card and uses the lowest size price', async () => {
    renderCard({
      ...coffee,
      options: { ...coffee.options!, price12oz: 129, price22oz: 99 },
    });
    expect(screen.getByText('From ₱99.00')).toBeInTheDocument();
    expect(screen.queryByText(coffee.description)).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it('requires options, sends quantity and selected IDs, and updates both cart counts on confirmed success', async () => {
    const { user } = renderCard(coffee, true);
    await open(user);
    expect(screen.getByText(coffee.description)).toBeInTheDocument();
    const add = screen.getByRole('button', { name: 'Add to cart' });
    expect(add).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: /22 oz/ }));
    expect(screen.getByRole('button', { name: /Add to cart/ })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Cold' }));
    await user.click(screen.getByRole('checkbox', { name: /Oat milk/ }));
    await user.click(screen.getByRole('button', { name: 'Increase quantity' }));
    await user.click(
      screen.getByRole('button', { name: 'Add to cart · ₱308.00' }),
    );
    await waitFor(() =>
      expect(mocks.addCartItem).toHaveBeenCalledWith(
        'token',
        'customer-1',
        coffee.id,
        2,
        {
          size: '22oz',
          temperature: 'cold',
          addOnIds: [addon],
        },
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('link', { name: /2 in cart/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Shared cart count')).toHaveTextContent('2');
    expect(
      screen.getByText('Added 2 × Test Latte to your cart.'),
    ).toHaveAttribute('role', 'status');
  });
  it('calculates decimal prices and add-ons in integer cents', async () => {
    const { user } = renderCard({
      ...coffee,
      options: {
        ...coffee.options!,
        price22oz: 129.2,
        addOns: [{ id: addon, name: 'Oat milk', price: 25.25 }],
      },
    });
    await open(user);
    await choose(user);
    await user.click(screen.getByRole('checkbox', { name: /Oat milk/ }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Quantity' }), {
      target: { value: '3' },
    });
    expect(
      screen.getByRole('button', { name: 'Add to cart · ₱463.35' }),
    ).toBeEnabled();
  });
  it('uses a fixed cold temperature and omits Non-coffee add-ons even for legacy configurations', async () => {
    const { user } = renderCard({
      ...coffee,
      category: 'non_coffee',
      options: { ...coffee.options!, temperatures: ['cold'] },
    });
    await open(user);
    expect(screen.getByText('Cold only')).toBeInTheDocument();
    expect(
      screen.queryByRole('radio', { name: 'Cold' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    await choose(user, '12 oz');
    await user.click(screen.getByRole('button', { name: /Add to cart/ }));
    await waitFor(() =>
      expect(mocks.addCartItem).toHaveBeenCalledWith(
        'token',
        'customer-1',
        coffee.id,
        1,
        {
          size: '12oz',
          temperature: 'cold',
          addOnIds: [],
        },
      ),
    );
  });
  it('retains choices after failure and retries only when requested', async () => {
    mocks.addCartItem.mockRejectedValueOnce(
      new Error('Unable to add this drink.'),
    );
    const { user } = renderCard();
    await open(user);
    await choose(user);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Quantity' }), {
      target: { value: '2' },
    });
    await user.click(screen.getByRole('button', { name: /Add to cart/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to add this drink.',
    );
    expect(screen.getByRole('radio', { name: /22 oz/ })).toBeChecked();
    expect(screen.getByRole('spinbutton')).toHaveValue(2);
    expect(mocks.addCartItem).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: /Add to cart/ }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(mocks.addCartItem).toHaveBeenCalledTimes(2);
  });
  it('starts fresh after dismissal and restores focus and scroll styles', async () => {
    const { user } = renderCard();
    await open(user);
    await choose(user);
    fireEvent.change(screen.getByRole('spinbutton'), {
      target: { value: '3' },
    });
    expect(document.body.style.overflow).toBe('hidden');
    await user.click(
      screen.getByRole('button', { name: 'Close customization' }),
    );
    expect(screen.getByRole('button', { name: 'Customize' })).toHaveFocus();
    expect(document.body.style.overflow).toBe('');
    await open(user);
    expect(screen.getByRole('spinbutton')).toHaveValue(1);
    expect(
      screen
        .getAllByRole('radio')
        .every((radio) => !(radio as HTMLInputElement).checked),
    ).toBe(true);
    fireEvent(
      screen.getByRole('dialog'),
      new Event('cancel', { cancelable: true }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it('prevents duplicate submissions and can dismiss a pending request without cancelling its result', async () => {
    let resolve!: (cart: Cart) => void;
    mocks.addCartItem.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const { user } = renderCard(coffee, true);
    await open(user);
    await choose(user);
    const add = screen.getByRole('button', { name: /Add to cart/ });
    fireEvent.click(add);
    fireEvent.click(add);
    await waitFor(() => expect(mocks.addCartItem).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Adding…' })).toBeDisabled(),
    );
    fireEvent(
      screen.getByRole('dialog'),
      new Event('cancel', { cancelable: true }),
    );
    expect(screen.getByLabelText('Search menu')).toHaveFocus();
    await act(async () => resolve(cartAt([1])));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Shared cart count')).toHaveTextContent('1');
    expect(mocks.addCartItem).toHaveBeenCalledTimes(1);
  });
  it('keeps a late failure visible on the originating card after closing', async () => {
    let reject!: (error: Error) => void;
    mocks.addCartItem.mockImplementation(
      () =>
        new Promise((_done, fail) => {
          reject = fail;
        }),
    );
    const { user } = renderCard();
    await open(user);
    await choose(user);
    await user.click(screen.getByRole('button', { name: /Add to cart/ }));
    await user.click(
      screen.getByRole('button', { name: 'Close customization' }),
    );
    await act(async () => reject(new Error('Request failed.')));
    expect(screen.getByRole('alert')).toHaveTextContent('Request failed.');
    expect(screen.getByRole('status')).not.toHaveTextContent('Added');
  });
  it('bounds quantity by the total across configurations and does not clamp a stale selection', async () => {
    mocks.getCart.mockResolvedValue(cartAt([50, 47]));
    const { user, client } = renderCard();
    await open(user);
    await choose(user);
    const quantity = screen.getByRole('spinbutton');
    expect(quantity).toHaveAttribute('max', '2');
    fireEvent.change(quantity, { target: { value: '2' } });
    expect(
      screen.getByRole('button', { name: 'Increase quantity' }),
    ).toBeDisabled();
    act(() =>
      client.setQueryData(['menu-cart', 'customer-1'], cartAt([50, 48], 2)),
    );
    expect(quantity).toHaveValue(2);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /Add to cart/ }),
      ).toBeDisabled(),
    );
    expect(
      screen.getByText('Choose a whole quantity from 1 to 1.'),
    ).toBeInTheDocument();
  });
  it.each(['0', '-1', '1.5', '', '100'])(
    'rejects invalid quantities %s',
    async (value) => {
      const { user } = renderCard();
      await open(user);
      await choose(user);
      fireEvent.change(screen.getByRole('spinbutton'), { target: { value } });
      expect(
        screen.getByRole('button', { name: /Add to cart/ }),
      ).toBeDisabled();
      fireEvent.submit(screen.getByRole('dialog').querySelector('form')!);
      expect(mocks.addCartItem).not.toHaveBeenCalled();
    },
  );
  it('keeps capped, unavailable, and unconfigured drinks visible without allowing additions', async () => {
    mocks.getCart.mockResolvedValue(cartAt([50, 49]));
    renderCard();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Customize' })).toBeDisabled(),
    );
    expect(await screen.findByText(/Maximum 99 per drink/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it.each([
    { ...coffee, options: null },
    { ...coffee, available: false },
  ])('blocks unavailable configuration %j', async (value) => {
    renderCard(value);
    expect(
      screen.getByRole('button', {
        name: value.available ? 'Options unavailable' : 'Unavailable',
      }),
    ).toBeDisabled();
  });
  it('lets customers retry an initial cart-read failure before customizing', async () => {
    mocks.getCart
      .mockRejectedValueOnce(new Error('Cart unavailable.'))
      .mockResolvedValue(empty);
    const { user } = renderCard();
    await user.click(await screen.findByRole('button', { name: 'Retry cart' }));
    await open(user);
    expect(mocks.getCart).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  it('keeps the shared mutation lock across different cards after dismissing a pending addition', async () => {
    let resolve!: (value: Cart) => void;
    mocks.addCartItem.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
        mutations: { retry: false },
      },
    });
    render(
      <QueryClientProvider client={client}>
        <input id="menu-search" />
        <CoffeeCard coffee={coffee} />
        <CoffeeCard
          coffee={{ ...coffee, id: 'coffee-2', name: 'Other Latte' }}
        />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    const buttons = await screen.findAllByRole('button', { name: 'Customize' });
    await waitFor(() => expect(buttons[0]).toBeEnabled());
    await user.click(buttons[0]);
    await choose(user);
    await user.click(screen.getByRole('button', { name: /Add to cart/ }));
    await user.click(
      screen.getByRole('button', { name: 'Close customization' }),
    );
    expect(buttons[1]).toBeDisabled();
    fireEvent.click(buttons[1]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mocks.addCartItem).toHaveBeenCalledTimes(1);
    await act(async () => resolve(cartAt([1])));
    await waitFor(() => expect(buttons[1]).toBeEnabled());
  });
  it('redirects signed-out visitors without opening a popup or adding a drink', async () => {
    mocks.auth.isAuthenticated = false;
    const { user } = renderCard();
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(mocks.push).toHaveBeenCalledWith('/login?next=%2Fmenu');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mocks.addCartItem).not.toHaveBeenCalled();
  });
  it('retains the image fallback', () => {
    renderCard({ ...coffee, imageUrl: 'https://example.test/coffee.jpg' });
    fireEvent.error(screen.getByRole('img', { name: coffee.name }));
    expect(screen.getByText('Photo unavailable')).toBeInTheDocument();
  });
});
