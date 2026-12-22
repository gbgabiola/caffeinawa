'use client';

import { useState } from 'react';

import {
  ADMIN_ORDERS_REFRESH_MS,
  adminOrderListQuery,
} from '@/lib/admin-queries';

import { useAdminListQuery } from './useAdminListQuery';

// Watches the newest orders whatever page or filter is on screen. On the
// default view this shares the list's own query, so it adds no request.
export function useNewOrders(accessToken: string | null) {
  const { items, meta } = useAdminListQuery({
    accessToken,
    ...adminOrderListQuery({ page: 1, search: '', status: '' }),
    refetchInterval: ADMIN_ORDERS_REFRESH_MS,
  });
  const newest = items[0]?.createdAt ?? '';
  const [seenUntil, setSeenUntil] = useState<string | null>(null);

  // Orders already there when the page opens are not new.
  if (seenUntil === null && meta) setSeenUntil(newest);

  const newOrders = items.filter(
    (order) =>
      seenUntil !== null &&
      order.createdAt > seenUntil &&
      order.status !== 'cancelled',
  );

  return {
    newOrderIds: new Set(newOrders.map((order) => order.id)),
    // Only the first page is watched, so a full page may not be all of them.
    hasMore:
      newOrders.length > 0 &&
      newOrders.length === items.length &&
      (meta?.total ?? 0) > items.length,
    markSeen: () => setSeenUntil(newest),
  };
}
