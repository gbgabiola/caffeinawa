'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import {
  GCASH_REFERENCE,
  normalizeGcashReference,
  type GcashPaymentDetails,
  type GcashPaymentState,
} from '@caffeinawa/types';

import FormField from '@/components/ui/FormField';
import { getGcashPayment, submitGcashReference } from '@/lib/api/gcash-payment';
import { philippineTime } from '@/lib/date-format';
import { formatPhilippineMobile } from '@/lib/phone';
import { userErrorMessage } from '@/lib/user-error';

const currencyFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
});

interface GcashPaymentProps {
  orderId: string;
  accessToken: string;
  /** From the order, which the page keeps up to date. */
  state: GcashPaymentState;
  onSubmitted: () => void;
}

export default function GcashPayment({
  orderId,
  accessToken,
  state,
  onSubmitted,
}: GcashPaymentProps) {
  const [details, setDetails] = useState<GcashPaymentDetails | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [reference, setReference] = useState('');
  const [referenceError, setReferenceError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const inFlight = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const justSubmitted = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    getGcashPayment(accessToken, orderId, controller.signal)
      .then((result) => {
        setDetails(result);
        setLoadError(null);
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setLoadError(
            userErrorMessage(cause, 'Unable to load your GCash payment.'),
          );
      });
    return () => controller.abort();
  }, [accessToken, orderId, state, refresh]);

  useEffect(() => {
    // The form is gone once the number is sent, so move focus to the result.
    if (details?.state !== 'checking' || !justSubmitted.current) return;
    justSubmitted.current = false;
    status.current?.focus();
  }, [details]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    const normalized = normalizeGcashReference(reference);
    if (!GCASH_REFERENCE.test(normalized)) {
      setReferenceError(
        'Enter the reference number from your GCash receipt, usually 13 digits.',
      );
      input.current?.focus();
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    setReferenceError(undefined);
    try {
      const result = await submitGcashReference(
        accessToken,
        orderId,
        normalized,
      );
      justSubmitted.current = true;
      setDetails(result);
      setReference('');
      onSubmitted();
    } catch (cause) {
      setReferenceError(
        userErrorMessage(cause, 'Unable to send your reference number.'),
      );
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  async function copyNumber(number: string) {
    try {
      await navigator.clipboard.writeText(number.replaceAll(' ', ''));
      setCopied(true);
    } catch {
      /* The number is on screen, so it can still be copied by hand. */
    }
  }

  if (loadError)
    return (
      <section
        aria-label="GCash payment"
        className="mt-5 rounded-xl border border-status-error-border bg-status-error-soft p-4 text-sm leading-7"
      >
        <p role="alert" className="text-status-error">
          {loadError}
        </p>
        <button
          type="button"
          onClick={() => setRefresh((count) => count + 1)}
          className="min-h-11 underline"
        >
          Try again
        </button>
      </section>
    );
  if (!details)
    return (
      <p role="status" className="mt-5 text-sm text-cafe-muted">
        Loading GCash payment details...
      </p>
    );
  if (details.state === 'checking')
    return (
      <section
        aria-label="GCash payment"
        className="mt-5 rounded-xl border border-cafe-border bg-cafe-cream p-4 text-sm leading-7"
      >
        <p ref={status} role="status" tabIndex={-1} className="outline-none">
          We received your GCash reference number{' '}
          <span className="font-mono font-semibold">{details.reference}</span>.
          You don&apos;t need to pay or send it again.
        </p>
      </section>
    );
  if (!details.account) return null;

  const { account } = details;
  const number = formatPhilippineMobile(account.number);
  return (
    <section
      aria-label="GCash payment"
      className="mt-5 rounded-xl border border-cafe-border bg-cafe-cream p-5"
    >
      <h2 className="font-semibold">
        1. Send exactly {currencyFormatter.format(details.amount)}
      </h2>

      {account.qrImage && (
        <>
          <Image
            src={account.qrImage}
            alt={`GCash QR code for ${account.name}`}
            width={320}
            height={320}
            unoptimized
            className="mx-auto mt-4 h-auto w-full max-w-64 rounded-lg bg-white"
          />
          <p className="mt-2 text-center text-sm">
            <a
              href={account.qrImage}
              download="caffeinawa-gcash-qr.png"
              className="inline-flex min-h-11 items-center underline"
            >
              Save QR code
            </a>
          </p>
        </>
      )}

      <dl className="mt-4 space-y-3 text-sm">
        {number && (
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <div>
              <dt className="text-cafe-muted">GCash number</dt>
              <dd className="font-mono text-base font-semibold">{number}</dd>
            </div>
            <button
              type="button"
              onClick={() => void copyNumber(number)}
              className="min-h-11 rounded-full border border-cafe-border px-4 font-semibold hover:bg-cafe-soft"
            >
              {copied ? 'Copied' : 'Copy number'}
            </button>
          </div>
        )}
        <div>
          <dt className="text-cafe-muted">Account name</dt>
          <dd className="font-semibold">{account.name}</dd>
        </div>
      </dl>

      <form onSubmit={submit} noValidate className="mt-6">
        <h2 className="font-semibold">2. Tell us you&apos;ve paid</h2>
        <div className="mt-3">
          <FormField
            htmlFor="gcash-reference"
            label="GCash reference number"
            description="It’s on your GCash receipt, usually 13 digits."
            error={referenceError}
          >
            <input
              ref={input}
              id="gcash-reference"
              required
              autoComplete="off"
              maxLength={40}
              value={reference}
              onChange={(event) => {
                setReference(event.target.value);
                setReferenceError(undefined);
              }}
              aria-invalid={Boolean(referenceError)}
              aria-describedby={
                referenceError
                  ? 'gcash-reference-description gcash-reference-error'
                  : 'gcash-reference-description'
              }
              className="mt-2 min-h-12 w-full rounded-lg border border-cafe-input-border bg-cafe-paper px-3 font-mono text-cafe-espresso"
            />
          </FormField>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="mt-4 min-h-12 w-full rounded-full bg-cafe-primary px-5 text-sm font-semibold text-cafe-on-primary hover:bg-cafe-primary-hover disabled:opacity-50"
        >
          {submitting ? 'Sending...' : 'I’ve paid'}
        </button>
      </form>

      {details.expiresAt && (
        <p className="mt-4 text-sm leading-6 text-cafe-muted">
          Send your reference number by{' '}
          {philippineTime.format(new Date(details.expiresAt))}, Philippine time.
          After that, an unpaid order is cancelled automatically.
        </p>
      )}
    </section>
  );
}
