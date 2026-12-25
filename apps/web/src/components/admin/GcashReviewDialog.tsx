'use client';

import { useRef, useState } from 'react';
import {
  GCASH_REFERENCE,
  normalizeGcashReference,
  type AdminPayment,
} from '@caffeinawa/types';

import Dialog from '@/components/ui/Dialog';
import FormField from '@/components/ui/FormField';
import { reviewGcashPayment } from '@/lib/api/admin-payments';
import { philippineDateTime } from '@/lib/date-format';
import { orderReference } from '@/lib/order-reference';
import { userErrorMessage } from '@/lib/user-error';

const currencyFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
});

interface GcashReviewDialogProps {
  payment: AdminPayment;
  accessToken: string;
  onClose: () => void;
  onReviewed: (message: string) => Promise<void>;
}

export default function GcashReviewDialog({
  payment,
  accessToken,
  onClose,
  onReviewed,
}: GcashReviewDialogProps) {
  const sent = payment.gcash?.reference;
  const [entered, setEntered] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<'confirm' | 'reject' | null>(null);
  const inFlight = useRef(false);
  const amount = currencyFormatter.format(payment.amount);
  const customer = payment.order.customer.name;

  async function review(action: 'confirm' | 'reject') {
    if (inFlight.current) return;
    const reference = sent ?? normalizeGcashReference(entered);
    if (!GCASH_REFERENCE.test(reference)) {
      setError('Enter the reference number shown in your GCash app.');
      return;
    }
    inFlight.current = true;
    setBusy(action);
    setError(undefined);
    try {
      await reviewGcashPayment(accessToken, payment.id, action, reference);
      await onReviewed(
        action === 'confirm'
          ? `${customer}’s payment is recorded and the order is confirmed.`
          : `${customer} can now send another reference number.`,
      );
    } catch (cause) {
      setError(userErrorMessage(cause, 'Unable to save this payment check.'));
      inFlight.current = false;
      setBusy(null);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      closeDisabled={busy !== null}
      title={sent ? 'Did this payment arrive?' : 'Record a GCash payment'}
      description={
        sent
          ? 'Find it in your GCash app first. The amount and reference number must both match. Don’t rely on a screenshot.'
          : 'Use this when the money is in your GCash account but the customer didn’t send a reference number.'
      }
    >
      <dl className="space-y-3 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-cafe-muted">Amount</dt>
          <dd className="text-lg font-semibold text-cafe-espresso">{amount}</dd>
        </div>
        {sent && (
          <div className="flex justify-between gap-4">
            <dt className="text-cafe-muted">Reference number</dt>
            <dd className="break-all text-right font-mono text-lg font-semibold text-cafe-espresso">
              {sent}
            </dd>
          </div>
        )}
        {payment.gcash?.submittedAt && (
          <div className="flex justify-between gap-4">
            <dt className="text-cafe-muted">Sent to us</dt>
            <dd className="text-right text-cafe-espresso">
              {philippineDateTime.format(new Date(payment.gcash.submittedAt))}
            </dd>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <dt className="text-cafe-muted">Order</dt>
          <dd className="text-right text-cafe-espresso">
            {customer} · {orderReference(payment.orderId)}
          </dd>
        </div>
      </dl>

      {!sent && (
        <div className="mt-5">
          <FormField htmlFor="gcash-review-reference" label="Reference number">
            <input
              id="gcash-review-reference"
              autoComplete="off"
              maxLength={40}
              value={entered}
              onChange={(event) => {
                setEntered(event.target.value);
                setError(undefined);
              }}
              className="mt-2 min-h-11 w-full rounded-lg border border-cafe-input-border bg-cafe-paper px-3 font-mono text-cafe-espresso"
            />
          </FormField>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 text-sm text-status-error">
          {error}
        </p>
      )}

      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={busy !== null}
          className="rounded-lg px-4 py-2.5 text-sm font-medium text-cafe-brown underline disabled:opacity-50"
        >
          Close
        </button>
        {sent && (
          <button
            type="button"
            onClick={() => void review('reject')}
            disabled={busy !== null}
            className="rounded-lg border border-cafe-input-border px-4 py-2.5 text-sm font-medium text-cafe-brown transition hover:bg-cafe-cream disabled:opacity-50"
          >
            {busy === 'reject' ? 'Saving...' : 'Not found'}
          </button>
        )}
        <button
          type="button"
          onClick={() => void review('confirm')}
          disabled={busy !== null}
          className="rounded-lg bg-cafe-primary px-4 py-2.5 text-sm font-medium text-cafe-on-primary transition hover:bg-cafe-primary-hover disabled:opacity-50"
        >
          {busy === 'confirm' ? 'Saving...' : 'Payment received'}
        </button>
      </div>
    </Dialog>
  );
}
