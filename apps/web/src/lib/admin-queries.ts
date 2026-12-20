import type { QueryClient } from '@tanstack/react-query';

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
