'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MAX_CART_ITEM_QUANTITY } from '@caffeinawa/types';
import type { Coffee, DrinkSelection } from '@caffeinawa/types';

import { useAuth } from '@/components/auth/AuthProvider';
import { useMenuCart } from '@/hooks/useMenuCart';
import CoffeePhoto from './CoffeePhoto';
import DrinkCustomizer from './DrinkCustomizer';

const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
});

export function CoffeeCard({ coffee }: { coffee: Coffee }) {
  const router = useRouter();
  const { customer, accessToken, isAuthenticated } = useAuth();
  const { cart, isLoading, isUpdating, cartError, retryCart, addCoffee } =
    useMenuCart();
  const trigger = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const session = useRef(0);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const signedIn = Boolean(isAuthenticated && customer && accessToken);
  const count =
    cart?.items
      .filter((item) => item.coffeeId === coffee.id)
      .reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const remaining = Math.max(0, MAX_CART_ITEM_QUANTITY - count);
  const options = coffee.options;
  const startingPrice = options
    ? Math.min(options.price12oz, options.price22oz)
    : coffee.price;
  const exhausted = signedIn && remaining === 0;

  function close() {
    ++session.current;
    setOpen(false);
  }
  function customize() {
    if (!signedIn) {
      router.push('/login?next=%2Fmenu');
      return;
    }
    if (cartError && !cart) {
      void retryCart();
      return;
    }
    if (!cart || isUpdating || !coffee.available || !options || exhausted)
      return;
    setError(null);
    setAnnouncement('');
    ++session.current;
    setOpen(true);
  }
  async function submit(selection: DrinkSelection, quantity: number) {
    if (
      submitting.current ||
      isUpdating ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > remaining
    )
      return;
    submitting.current = true;
    const activeSession = session.current;
    setError(null);
    try {
      const result = await addCoffee(coffee.id, selection, quantity);
      if (!result) return;
      setAnnouncement(`Added ${quantity} × ${coffee.name} to your cart.`);
      if (session.current === activeSession) setOpen(false);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Unable to add this drink. Please try again.',
      );
    } finally {
      submitting.current = false;
    }
  }

  return (
    <article
      id={`drink-${coffee.id}`}
      className="cafe-card flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-cafe-border bg-cafe-paper"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-cafe-soft">
        <CoffeePhoto source={coffee.imageUrl} name={coffee.name} />
        {count > 0 && (
          <a
            href="/cart/"
            className="absolute right-3 top-3 inline-flex min-h-11 items-center rounded-full bg-cafe-paper/95 px-3 text-xs font-medium text-cafe-accent underline underline-offset-4"
          >
            {count} in cart
          </a>
        )}
        {!coffee.available && (
          <span className="absolute bottom-3 right-3 rounded-full bg-cafe-paper/95 px-3 py-1 text-xs font-medium text-cafe-brown">
            Unavailable
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3 className="break-words font-display text-xl font-bold leading-tight tracking-[-0.035em] text-cafe-espresso sm:text-2xl">
          {coffee.name}
        </h3>
        <p className="mt-2 text-sm font-medium tabular-nums text-cafe-espresso">
          {options ? 'From ' : ''}
          {money.format(startingPrice)}
        </p>
        <div className="mt-auto pt-4">
          <button
            ref={trigger}
            type="button"
            onClick={customize}
            aria-haspopup="dialog"
            aria-busy={isLoading || isUpdating}
            disabled={
              isLoading ||
              isUpdating ||
              !coffee.available ||
              !options ||
              exhausted
            }
            className="flex min-h-11 w-full items-center justify-center rounded-xl bg-cafe-primary px-3 py-2 text-sm font-medium text-cafe-on-primary hover:bg-cafe-primary-hover disabled:opacity-50"
          >
            {!coffee.available
              ? 'Unavailable'
              : !options
                ? 'Options unavailable'
                : !signedIn
                  ? 'Sign in'
                  : cartError && !cart
                    ? 'Retry cart'
                    : 'Customize'}
          </button>
        </div>
        {exhausted && (
          <p className="mt-2 text-xs leading-5 text-cafe-muted">
            Maximum {MAX_CART_ITEM_QUANTITY} per drink. Reduce quantities in
            Cart to add more.
          </p>
        )}
        {!open && (error || cartError) && (
          <p role="alert" className="mt-3 text-sm text-status-error">
            {error ?? cartError?.message}
          </p>
        )}
        <p role="status" className="sr-only">
          {announcement}
        </p>
      </div>
      {open && options && (
        <DrinkCustomizer
          key={JSON.stringify(options)}
          coffee={coffee}
          options={options}
          remaining={remaining}
          busy={isUpdating}
          error={error}
          trigger={trigger}
          onClose={close}
          onSubmit={submit}
        />
      )}
    </article>
  );
}
