'use client';

import { useStoreOrdering } from '@/hooks/useStoreOrdering';

import { CLOSED_ORDERING_MESSAGE } from './ClosedOrderingNotice';

export default function StoreOrderingNotice() {
  const ordering = useStoreOrdering();

  if (ordering.isPending) {
    return (
      <p
        role="status"
        className="rounded-xl border border-cafe-border bg-cafe-paper px-4 py-3 text-sm text-cafe-muted"
      >
        Checking ordering availability...
      </p>
    );
  }

  if (ordering.isError) {
    return (
      <div className="rounded-xl border border-status-warning-border bg-status-warning-soft px-4 py-3">
        <p role="alert" className="text-sm leading-6 text-status-warning">
          We couldn&apos;t check whether ordering is open.
        </p>

        <button
          type="button"
          onClick={() => void ordering.refetch()}
          disabled={ordering.isFetching}
          className="mt-2 min-h-11 text-sm font-semibold text-status-warning underline underline-offset-4 disabled:opacity-50"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <p
      role="status"
      className="rounded-xl border border-cafe-border bg-cafe-paper px-4 py-3 text-sm leading-6 text-cafe-brown"
    >
      {ordering.data.acceptingOrders
        ? 'Ordering is open. Find your next coffee moment.'
        : CLOSED_ORDERING_MESSAGE}
    </p>
  );
}
