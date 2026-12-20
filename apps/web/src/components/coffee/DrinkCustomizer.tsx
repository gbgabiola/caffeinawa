'use client';

import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import type { Coffee, DrinkOptions, DrinkSelection } from '@caffeinawa/types';
import CoffeePhoto from './CoffeePhoto';
import styles from './DrinkCustomizer.module.css';

const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
});
const optionClass =
  'flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-cafe-border p-3 text-sm has-checked:border-cafe-accent has-checked:bg-cafe-soft has-disabled:cursor-not-allowed has-disabled:opacity-60';

interface Props {
  coffee: Coffee;
  options: DrinkOptions;
  remaining: number;
  busy: boolean;
  error: string | null;
  trigger: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onSubmit: (selection: DrinkSelection, quantity: number) => Promise<void>;
}

export default function DrinkCustomizer({
  coffee,
  options,
  remaining,
  busy,
  error,
  trigger,
  onClose,
  onSubmit,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [size, setSize] = useState<DrinkSelection['size'] | ''>('');
  const [temperature, setTemperature] = useState<
    DrinkSelection['temperature'] | ''
  >('');
  const [addOnIds, setAddOnIds] = useState<string[]>([]);
  const [rawQuantity, setRawQuantity] = useState('1');
  const quantity = Number(rawQuantity);
  const validQuantity =
    Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= remaining;
  const selectedTemperature =
    options.temperatures.length === 1 ? options.temperatures[0] : temperature;
  const eligibleAddOns = coffee.category === 'non_coffee' ? [] : options.addOns;
  const selectedAddOns = eligibleAddOns.filter((addOn) =>
    addOnIds.includes(addOn.id),
  );
  const unitCents = size
    ? Math.round(
        (size === '12oz' ? options.price12oz : options.price22oz) * 100,
      ) +
      selectedAddOns.reduce(
        (sum, addOn) => sum + Math.round(addOn.price * 100),
        0,
      )
    : null;
  const totalCents =
    unitCents !== null && validQuantity ? unitCents * quantity : null;
  const canAdd = Boolean(
    size && selectedTemperature && validQuantity && coffee.available && !busy,
  );

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const button = trigger.current;
    const bodyOverflow = document.body.style.overflow;
    const rootOverflow = document.documentElement.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    element.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
    return () => {
      element.close();
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = rootOverflow;
      if (button?.isConnected && !button.disabled) button.focus();
      else document.getElementById('menu-search')?.focus();
    };
  }, [trigger]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canAdd || !size || !selectedTemperature) return;
    void onSubmit(
      {
        size,
        temperature: selectedTemperature,
        addOnIds: selectedAddOns.map((addOn) => addOn.id),
      },
      quantity,
    );
  }

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const controls = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]',
          ),
        ].filter((element) => element.tabIndex >= 0);
        const first = controls[0],
          last = controls.at(-1);
        if (!first || !last) return;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const bounds = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom
          )
            onClose();
        }
      }}
    >
      <header className="flex shrink-0 items-start gap-4 border-b border-cafe-border p-5">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-cafe-soft">
          <CoffeePhoto source={coffee.imageUrl} name={coffee.name} />
        </div>
        <div className="min-w-0 flex-1">
          <h2
            id={`${id}-title`}
            className="break-words font-display text-2xl font-bold leading-tight text-cafe-espresso"
          >
            {coffee.name}
          </h2>
          {unitCents !== null && (
            <p className="mt-2 text-sm font-medium tabular-nums text-cafe-espresso">
              {money.format(unitCents / 100)} each
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close customization"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl text-cafe-muted hover:bg-cafe-soft"
        >
          ×
        </button>
      </header>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className={styles.content}>
          <p
            id={`${id}-description`}
            className="mb-5 text-sm leading-6 text-cafe-muted"
          >
            {coffee.description}
          </p>

          <fieldset disabled={busy} className="space-y-5">
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Size</legend>
              <div className="grid grid-cols-2 gap-3">
                {(['12oz', '22oz'] as const).map((value) => (
                  <label key={value} className={optionClass}>
                    <input
                      className="accent-cafe-accent"
                      type="radio"
                      name={`${id}-size`}
                      value={value}
                      checked={size === value}
                      onChange={() => setSize(value)}
                      required
                    />
                    <span>
                      {value === '12oz' ? '12 oz' : '22 oz'}{' '}
                      <span className="block tabular-nums text-cafe-muted">
                        {money.format(
                          value === '12oz'
                            ? options.price12oz
                            : options.price22oz,
                        )}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {options.temperatures.length === 1 ? (
              <p className="text-sm text-cafe-muted">
                {selectedTemperature === 'hot' ? 'Hot' : 'Cold'} only
              </p>
            ) : (
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">
                  Temperature
                </legend>
                <div className="grid grid-cols-2 gap-3">
                  {options.temperatures.map((value) => (
                    <label key={value} className={optionClass}>
                      <input
                        className="accent-cafe-accent"
                        type="radio"
                        name={`${id}-temperature`}
                        value={value}
                        checked={temperature === value}
                        onChange={() => setTemperature(value)}
                        required
                      />
                      {value === 'hot' ? 'Hot' : 'Cold'}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {eligibleAddOns.length > 0 && (
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">
                  Optional add-ons
                </legend>
                <p className="mb-2 text-xs leading-5 text-cafe-muted">
                  Prices apply to each drink.
                </p>
                <div className="space-y-2">
                  {eligibleAddOns.map((addOn) => (
                    <label key={addOn.id} className={optionClass}>
                      <input
                        className="accent-cafe-accent"
                        type="checkbox"
                        checked={addOnIds.includes(addOn.id)}
                        onChange={(event) =>
                          setAddOnIds((ids) =>
                            event.target.checked
                              ? [...ids, addOn.id]
                              : ids.filter((value) => value !== addOn.id),
                          )
                        }
                      />
                      <span className="flex-1">{addOn.name}</span>
                      <span className="tabular-nums text-cafe-muted">
                        +{money.format(addOn.price)}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </fieldset>
          {!coffee.available && (
            <p role="status" className="mt-4 text-sm text-cafe-muted">
              This drink is currently unavailable.
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl bg-status-error-soft p-3 text-sm text-status-error"
            >
              {error}
            </p>
          )}
        </div>
        <footer className={styles.footer}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <label htmlFor={`${id}-quantity`} className="text-sm font-semibold">
              Quantity
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={busy || !validQuantity || quantity <= 1}
                onClick={() => setRawQuantity(String(quantity - 1))}
                className="h-11 w-11 rounded-lg border border-cafe-border disabled:opacity-40"
              >
                −
              </button>
              <input
                id={`${id}-quantity`}
                type="number"
                inputMode="numeric"
                min="1"
                max={remaining}
                step="1"
                value={rawQuantity}
                onChange={(event) => setRawQuantity(event.target.value)}
                disabled={busy}
                aria-describedby={
                  !validQuantity ? `${id}-quantity-error` : undefined
                }
                aria-invalid={!validQuantity}
                className="h-11 w-16 rounded-lg border border-cafe-input-border bg-cafe-paper px-2 text-center tabular-nums text-cafe-espresso"
              />
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={busy || !validQuantity || quantity >= remaining}
                onClick={() => setRawQuantity(String(quantity + 1))}
                className="h-11 w-11 rounded-lg border border-cafe-border disabled:opacity-40"
              >
                +
              </button>
            </div>
          </div>
          {!validQuantity && (
            <p
              id={`${id}-quantity-error`}
              role="status"
              className="mb-3 text-sm text-status-error"
            >
              {remaining > 0
                ? `Choose a whole quantity from 1 to ${remaining}.`
                : 'Your cart has reached the limit for this drink. Reduce quantities in Cart before adding more.'}
            </p>
          )}
          <button
            type="submit"
            disabled={!canAdd}
            className="flex min-h-12 w-full items-center justify-center rounded-xl bg-cafe-primary px-4 py-3 text-sm font-semibold tabular-nums text-cafe-on-primary hover:bg-cafe-primary-hover disabled:opacity-50"
          >
            {busy
              ? 'Adding…'
              : `Add to cart${totalCents === null ? '' : ` · ${money.format(totalCents / 100)}`}`}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
