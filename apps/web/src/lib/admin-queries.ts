import type { QueryClient } from '@tanstack/react-query';

import { ADMIN_PAGE_SIZE } from '@/constants/admin';
import { getAdminOrders } from '@/lib/api/admin-orders';

import type { OrderStatus } from '@caffeinawa/types';

export const ADMIN_ORDERS_REFRESH_MS = 30_000;

export function adminOrderListQuery({
  page,
  search,
  status,
}: {
  page: number;
  search: string;
  status: OrderStatus | '';
}) {
  return {
    queryKey: [
      'admin',
      'orders',
      { page, pageSize: ADMIN_PAGE_SIZE, search, status },
    ],
    queryFn: (accessToken: string) =>
      getAdminOrders(accessToken, {
        page,
        pageSize: ADMIN_PAGE_SIZE,
        search,
        ...(status ? { status } : {}),
      }),
  };
}

// Orders, payments and customers appear in one another's lists, and settling a
// cash payment also confirms its order. A change in one section therefore marks
// all three stale; only the lists on screen refetch immediately.
const ADMIN_SALES_QUERY_KEYS = [
  ['admin', 'orders'],
  ['admin', 'payments'],
  ['admin', 'customers'],
] as const;

export async function invalidateAdminSales(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all(
    ADMIN_SALES_QUERY_KEYS.map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  );
}
