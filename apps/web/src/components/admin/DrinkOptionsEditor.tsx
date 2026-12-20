import type { DrinkOptions } from '@caffeinawa/types';
const control =
  'mt-1 w-full rounded-lg border border-cafe-input-border bg-cafe-paper p-2 text-cafe-espresso';
export default function DrinkOptionsEditor({
  value,
  onChange,
  disabled = false,
  legacyPrice,
  allowAddOns = true,
}: {
  value: DrinkOptions | null;
  onChange: (v: DrinkOptions) => void;
  disabled?: boolean;
  legacyPrice: number;
  allowAddOns?: boolean;
}) {
  if (!value)
    return (
      <div className="md:col-span-2 rounded-lg border border-cafe-border p-4">
        <p className="text-sm text-cafe-muted">
          Configure sizes and temperatures before customers can order this
          drink. Its existing price is retained until setup.
        </p>
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            onChange({
              price12oz: legacyPrice || 0,
              price22oz: 0,
              temperatures: [],
              addOns: [],
            })
          }
          className="mt-3 underline"
        >
          Configure drink options
        </button>
      </div>
    );
  return (
    <fieldset
      disabled={disabled}
      className="md:col-span-2 space-y-4 rounded-lg border border-cafe-border p-4"
    >
      <legend className="font-semibold">Drink options</legend>
      <div className="grid grid-cols-2 gap-4">
        {(['price12oz', 'price22oz'] as const).map((key, i) => (
          <label key={key}>
            {i === 0 ? '12 oz price' : '22 oz price'}
            <input
              type="number"
              min="0.01"
              max="99999.99"
              step="0.01"
              value={value[key] || ''}
              onChange={(e) =>
                onChange({ ...value, [key]: Number(e.target.value) })
              }
              className={control}
            />
          </label>
        ))}
      </div>
      <fieldset>
        <legend>Available temperatures</legend>
        <div className="mt-2 flex gap-6">
          {(['hot', 'cold'] as const).map((t) => (
            <label key={t} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={value.temperatures.includes(t)}
                onChange={(e) =>
                  onChange({
                    ...value,
                    temperatures: e.target.checked
                      ? [...value.temperatures, t]
                      : value.temperatures.filter((v) => v !== t),
                  })
                }
              />
              {t === 'hot' ? 'Hot' : 'Cold'}
            </label>
          ))}
        </div>
      </fieldset>
      {allowAddOns ? (
        <fieldset className="space-y-3">
          <legend>Add-ons for this drink</legend>
          <p className="text-sm text-cafe-muted">
            Optional. Each selected add-on is charged once per drink.
          </p>
          {value.addOns.map((addon, index) => (
            <div key={addon.id} className="flex flex-wrap items-end gap-2">
              <label className="min-w-32 flex-1">
                Add-on {index + 1} name
                <input
                  maxLength={60}
                  value={addon.name}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      addOns: value.addOns.map((a) =>
                        a.id === addon.id ? { ...a, name: e.target.value } : a,
                      ),
                    })
                  }
                  className={control}
                />
              </label>
              <label className="w-28">
                Price
                <input
                  type="number"
                  min="0.01"
                  max="99999.99"
                  step="0.01"
                  value={addon.price || ''}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      addOns: value.addOns.map((a) =>
                        a.id === addon.id
                          ? { ...a, price: Number(e.target.value) }
                          : a,
                      ),
                    })
                  }
                  className={control}
                />
              </label>
              <button
                type="button"
                aria-label={`Remove add-on ${index + 1}`}
                onClick={() =>
                  onChange({
                    ...value,
                    addOns: value.addOns.filter((a) => a.id !== addon.id),
                  })
                }
                className="min-h-11 px-2 underline"
              >
                Remove
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={value.addOns.length >= 16}
            onClick={() =>
              onChange({
                ...value,
                addOns: [
                  ...value.addOns,
                  { id: crypto.randomUUID(), name: '', price: 0 },
                ],
              })
            }
            className="min-h-11 underline"
          >
            Add an add-on
          </button>
        </fieldset>
      ) : (
        <p className="text-sm text-cafe-muted">
          Add-ons are not available for Non-coffee drinks.
        </p>
      )}
    </fieldset>
  );
}
