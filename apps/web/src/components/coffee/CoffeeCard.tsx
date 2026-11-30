'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { useAuth } from '@/components/auth/AuthProvider';
import { useMenuCart } from '@/hooks/useMenuCart';

import { MAX_CART_ITEM_QUANTITY } from '@caffeinawa/types';
import type { Coffee, DrinkSelection } from '@caffeinawa/types';

interface CoffeeCardProps {
  coffee: Coffee;
}

interface CoffeePhotoProps {
  source?: string;
  name: string;
}

const currencyFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
});

function CoffeePhoto({ source, name }: CoffeePhotoProps) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const imageSource = source?.trim();

  const isSupportedSource =
    Boolean(imageSource) &&
    (/^https?:\/\//i.test(imageSource ?? '') || (imageSource?.startsWith('/') && !imageSource.startsWith('//')));

  if (!imageSource || !isSupportedSource || failedSource === imageSource) {
    return (
      <div
        aria-hidden="true"
        className="flex h-full min-h-40 flex-col items-center justify-center gap-3 bg-cafe-soft text-cafe-muted"
      >
        <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-14 w-14">
          <path d="M14 25h29v13a14.5 14.5 0 0 1-29 0V25Z" strokeLinejoin="round" />
          <path d="M43 28h5a7 7 0 0 1 0 14h-6M10 54h39M23 10c-5 5 5 6 0 11M34 8c-5 5 5 7 0 12" strokeLinecap="round" />
        </svg>

        <span className="px-2 text-center text-[10px] uppercase tracking-widest">Photo unavailable</span>
      </div>
    );
  }

  return (
    <Image
      src={imageSource}
      alt={name}
      fill
      unoptimized
      sizes="(max-width: 639px) 112px, (max-width: 1023px) 50vw, 33vw"
      onError={() => setFailedSource(imageSource)}
      className="object-cover"
    />
  );
}

function CoffeeCardContent({ coffee }: CoffeeCardProps) {
  const router = useRouter();
  const { customer, accessToken, isAuthenticated } = useAuth();

  const { cart, isLoading: loadingCart, isUpdating: updating, error: cartError, addCoffee } = useMenuCart();

  const quantity =
    cart?.items.filter(item => item.coffeeId === coffee.id).reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const [size, setSize] = useState<DrinkSelection['size'] | ''>('');
  const [temperature, setTemperature] = useState<DrinkSelection['temperature'] | ''>('');
  const [addOnIds, setAddOnIds] = useState<string[]>([]);
  const options = coffee.options;
  const selectedTemperature = options?.temperatures.length === 1 ? options.temperatures[0] : temperature;
  const error = cartError?.message ?? null;
  async function handleIncrement() {
    if (!isAuthenticated || !customer || !accessToken) {
      router.push('/login?next=%2Fmenu');
      return;
    }
    if (
      !size ||
      !selectedTemperature ||
      !options ||
      loadingCart ||
      updating ||
      !coffee.available ||
      quantity >= MAX_CART_ITEM_QUANTITY
    )
      return;
    try {
      await addCoffee(coffee.id, {
        size,
        temperature: selectedTemperature,
        addOnIds: coffee.category === 'non_coffee' ? [] : addOnIds,
      });
    } catch {
      /* The shared cart mutation displays failures. */
    }
  }

  return (
    <article
      id={`drink-${coffee.id}`}
      className="grid grid-cols-[104px_minmax(0,1fr)] overflow-hidden rounded-2xl border border-cafe-border bg-cafe-paper transition-shadow hover:shadow-md hover:shadow-cafe-espresso/5 sm:flex sm:flex-col"
    >
      <div className="relative min-h-48 overflow-hidden bg-cafe-soft sm:aspect-[16/10] sm:min-h-0">
        <CoffeePhoto source={coffee.imageUrl} name={coffee.name} />

        {!coffee.available && (
          <span className="absolute bottom-3 left-2 right-2 rounded-full bg-cafe-paper/95 px-2 py-1 text-center text-[10px] font-semibold text-cafe-brown sm:left-auto sm:right-3 sm:px-3 sm:text-xs">
            Unavailable
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-cafe-accent">
          {coffee.category.replaceAll('_', ' ')}
        </p>

        <h3 className="mt-1 break-words font-display text-xl font-bold leading-tight tracking-[-0.035em] text-cafe-espresso sm:text-2xl">
          {coffee.name}
        </h3>

        <p className="mt-2 flex-1 text-xs leading-5 text-cafe-muted sm:text-sm sm:leading-6">{coffee.description}</p>

        <p className="mb-3 mt-3 text-base font-semibold tabular-nums text-cafe-espresso sm:text-lg">
          {options
            ? `12 oz ${currencyFormatter.format(options.price12oz)} · 22 oz ${currencyFormatter.format(options.price22oz)}`
            : currencyFormatter.format(coffee.price)}
        </p>

        {loadingCart ? (
          <p role="status">Loading your cart...</p>
        ) : !coffee.available ? (
          <p>Currently unavailable</p>
        ) : !options ? (
          <p className="text-sm text-cafe-muted">Drink options are being updated. Please check back.</p>
        ) : (
          <div className="space-y-3">
            <label className="block text-sm">
              Size
              <select
                aria-label={`Size for ${coffee.name}`}
                value={size}
                onChange={e => setSize(e.target.value as DrinkSelection['size'] | '')}
                className="mt-1 min-h-11 w-full rounded-lg border border-cafe-border bg-cafe-paper p-2"
              >
                <option value="">Choose a size</option>
                <option value="12oz">12 oz — {currencyFormatter.format(options.price12oz)}</option>
                <option value="22oz">22 oz — {currencyFormatter.format(options.price22oz)}</option>
              </select>
            </label>
            {options.temperatures.length === 1 ? (
              <p className="text-sm">{selectedTemperature === 'hot' ? 'Hot' : 'Cold'} only</p>
            ) : (
              <label className="block text-sm">
                Temperature
                <select
                  aria-label={`Temperature for ${coffee.name}`}
                  value={temperature}
                  onChange={e => setTemperature(e.target.value as DrinkSelection['temperature'] | '')}
                  className="mt-1 min-h-11 w-full rounded-lg border border-cafe-border bg-cafe-paper p-2"
                >
                  <option value="">Choose a temperature</option>
                  {options.temperatures.map(t => (
                    <option key={t} value={t}>
                      {t === 'hot' ? 'Hot' : 'Cold'}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {coffee.category !== 'non_coffee' && options.addOns.length > 0 && (
              <fieldset>
                <legend className="text-sm">Optional add-ons (per drink)</legend>
                {options.addOns.map(a => (
                  <label key={a.id} className="flex min-h-11 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={addOnIds.includes(a.id)}
                      onChange={e =>
                        setAddOnIds(ids => (e.target.checked ? [...ids, a.id] : ids.filter(id => id !== a.id)))
                      }
                    />
                    {a.name} +{currencyFormatter.format(a.price)}
                  </label>
                ))}
              </fieldset>
            )}
            <button
              type="button"
              disabled={
                updating || quantity >= MAX_CART_ITEM_QUANTITY || (isAuthenticated && (!size || !selectedTemperature))
              }
              onClick={() => void handleIncrement()}
              className="flex min-h-11 w-full items-center justify-center rounded-xl bg-cafe-primary px-3 text-sm font-medium text-cafe-on-primary disabled:opacity-50"
            >
              {updating ? 'Adding...' : isAuthenticated ? 'Add to cart' : 'Sign In'}
            </button>
            {quantity > 0 && (
              <a href="/cart/" className="block min-h-11 py-2 text-center text-sm underline">
                {quantity} in cart · View cart
              </a>
            )}
          </div>
        )}

        {quantity >= MAX_CART_ITEM_QUANTITY && (
          <p role="status" className="mt-3 text-xs leading-5 text-cafe-muted">
            Maximum {MAX_CART_ITEM_QUANTITY} drinks per coffee.
            {quantity > MAX_CART_ITEM_QUANTITY && ' Reduce quantities or remove drinks from your cart.'}
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg bg-status-error-soft px-3 py-2 text-xs leading-5 text-status-error"
          >
            {error}
          </p>
        )}
      </div>
    </article>
  );
}

export function CoffeeCard({ coffee }: CoffeeCardProps) {
  return <CoffeeCardContent key={JSON.stringify(coffee.options)} coffee={coffee} />;
}
