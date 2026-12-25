'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  COFFEE_IMAGE_MAX_BYTES,
  COFFEE_IMAGE_TYPES,
  type GcashSettings,
  type GcashSettingsInput,
} from '@caffeinawa/types';

import { useAuth } from '@/components/auth/AuthProvider';
import FormField from '@/components/ui/FormField';
import { formatPhilippineMobile } from '@/lib/phone';
import {
  getGcashSettings,
  removeGcashQr,
  updateGcashSettings,
  uploadGcashQr,
} from './store.api';

const QUERY_KEY = ['admin', 'gcash-settings'] as const;
const inputClasses =
  'mt-2 min-h-11 w-full rounded-lg border border-cafe-input-border bg-cafe-paper px-3 text-cafe-espresso';

export default function GcashSettingsPanel() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<GcashSettingsInput | null>(null);
  const [message, setMessage] = useState('');
  const [fileError, setFileError] = useState<string>();
  const file = useRef<HTMLInputElement>(null);

  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => getGcashSettings(accessToken as string),
    enabled: Boolean(accessToken),
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: (save: (token: string) => Promise<GcashSettings>) => {
      if (!accessToken) throw new Error('Authentication required.');
      return save(accessToken);
    },
    retry: false,
    onSuccess: (saved) => {
      queryClient.setQueryData(QUERY_KEY, saved);
      void queryClient.invalidateQueries({ queryKey: ['store', 'ordering'] });
    },
  });

  const saved = query.data;
  const current: GcashSettingsInput | undefined =
    draft ??
    (saved && {
      enabled: saved.enabled,
      accountName: saved.accountName,
      accountNumber: formatPhilippineMobile(saved.accountNumber),
    });
  const busy = mutation.isPending;

  function edit(change: Partial<GcashSettingsInput>) {
    if (!current) return;
    setDraft({ ...current, ...change });
    setMessage('');
  }

  function run(
    save: (token: string) => Promise<GcashSettings>,
    done: string,
    onSaved?: () => void,
  ) {
    if (busy) return;
    setMessage('');
    mutation.mutate(save, {
      onSuccess: () => {
        onSaved?.();
        setMessage(done);
      },
    });
  }

  function chooseQr(next: File | undefined) {
    setFileError(undefined);
    if (!next) return;
    if (
      !COFFEE_IMAGE_TYPES.some((type) => type === next.type) ||
      next.size === 0 ||
      next.size > COFFEE_IMAGE_MAX_BYTES
    ) {
      setFileError('Choose a JPEG, PNG or WebP image, 3 MB or smaller.');
    } else {
      run(
        (token) => uploadGcashQr(token, next),
        'QR code saved. Scan it below to check it opens your account.',
      );
    }
    if (file.current) file.current.value = '';
  }

  return (
    <section
      aria-labelledby="gcash-settings-heading"
      className="mt-6 rounded-xl border border-cafe-border bg-cafe-paper p-6"
    >
      <h2
        id="gcash-settings-heading"
        className="text-lg font-semibold text-cafe-espresso"
      >
        GCash payments
      </h2>
      <p className="mt-2 text-sm leading-6 text-cafe-muted">
        Customers send the money straight to this account, and you check each
        payment by hand. The details are shown only to signed-in customers with
        an unpaid GCash order.
      </p>

      {query.isPending ? (
        <p role="status" className="mt-4 text-sm text-cafe-muted">
          Loading GCash details...
        </p>
      ) : !current || !saved ? (
        <div className="mt-4">
          <p role="alert" className="text-sm text-status-error">
            Unable to load GCash details.
          </p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
            className="mt-3 rounded-lg border border-cafe-input-border px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-6 md:grid-cols-2">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                run(
                  (token) => updateGcashSettings(token, current),
                  'GCash details saved.',
                  () => setDraft(null),
                );
              }}
            >
              <fieldset disabled={busy} className="space-y-5">
                <legend className="sr-only">GCash account</legend>
                <FormField
                  htmlFor="gcash-name"
                  label="Account name"
                  description="As GCash shows it to senders, so customers know they have the right account."
                >
                  <input
                    id="gcash-name"
                    maxLength={100}
                    autoComplete="off"
                    value={current.accountName}
                    onChange={(event) =>
                      edit({ accountName: event.target.value })
                    }
                    aria-describedby="gcash-name-description"
                    className={inputClasses}
                  />
                </FormField>
                <FormField
                  htmlFor="gcash-number"
                  label="GCash number"
                  description="Leave blank to share only the QR code."
                >
                  <input
                    id="gcash-number"
                    type="tel"
                    maxLength={20}
                    autoComplete="off"
                    placeholder="0917 123 4567"
                    value={current.accountNumber}
                    onChange={(event) =>
                      edit({ accountNumber: event.target.value })
                    }
                    aria-describedby="gcash-number-description"
                    className={inputClasses}
                  />
                </FormField>
                <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-cafe-espresso">
                  <input
                    type="checkbox"
                    checked={current.enabled}
                    onChange={(event) =>
                      edit({ enabled: event.target.checked })
                    }
                    className="h-4 w-4 accent-cafe-accent"
                  />
                  Offer GCash at checkout
                </label>
                <button
                  type="submit"
                  disabled={!draft}
                  className="min-h-11 rounded-lg bg-cafe-primary px-5 text-sm font-semibold text-cafe-on-primary hover:bg-cafe-primary-hover disabled:opacity-50"
                >
                  {busy ? 'Saving...' : 'Save GCash details'}
                </button>
              </fieldset>
            </form>

            <div>
              <FormField
                htmlFor="gcash-qr"
                label={saved.qrImage ? 'Replace QR code' : 'Add QR code'}
                description="A picture of your GCash QR code: JPEG, PNG or WebP, up to 3 MB. Crop it to the code. Saved as soon as you choose it."
                error={fileError}
              >
                <input
                  ref={file}
                  id="gcash-qr"
                  type="file"
                  accept={COFFEE_IMAGE_TYPES.join(',')}
                  disabled={busy}
                  onChange={(event) => chooseQr(event.target.files?.[0])}
                  aria-invalid={Boolean(fileError)}
                  aria-describedby={
                    fileError
                      ? 'gcash-qr-description gcash-qr-error'
                      : 'gcash-qr-description'
                  }
                  className="mt-2 block w-full text-sm"
                />
              </FormField>
              {saved.qrImage && (
                <>
                  <Image
                    src={saved.qrImage}
                    alt="Your current GCash QR code"
                    width={320}
                    height={320}
                    unoptimized
                    className="mt-4 h-auto w-full max-w-52 rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(removeGcashQr, 'QR code removed.')}
                    className="mt-2 min-h-11 text-sm underline disabled:opacity-50"
                  >
                    Remove QR code
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Always present, so screen readers announce changes. */}
          <p role="status" className="mt-4 text-sm text-status-success">
            {message}
          </p>
          {mutation.isError && (
            <p role="alert" className="mt-2 text-sm text-status-error">
              {mutation.error.message}
            </p>
          )}
        </>
      )}
    </section>
  );
}
