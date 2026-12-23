'use client';

import { useEffect, useState } from 'react';

import { getStoreOrdering } from './store.api';

export const CLOSED_ORDERING_MESSAGE =
  'Ordering is currently closed. You can browse and prepare your cart for our next selling period.';

// Stays silent unless ordering is known to be closed. The menu and checkout
// show the live status, including when it can't be checked.
export default function ClosedOrderingNotice({
  className = '',
}: {
  className?: string;
}) {
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    getStoreOrdering().then(
      (status) => {
        if (!cancelled) setClosed(!status.acceptingOrders);
      },
      () => undefined,
    );

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div role="status">
      {closed && (
        <p
          className={`rounded-xl border border-cafe-border bg-cafe-paper px-4 py-3 text-sm leading-6 text-cafe-brown ${className}`}
        >
          {CLOSED_ORDERING_MESSAGE}
        </p>
      )}
    </div>
  );
}
