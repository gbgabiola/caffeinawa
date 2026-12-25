'use client';
import { drinkDescription } from '@caffeinawa/types';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';

import AdminListState from '@/components/admin/AdminListState';
import AdminListToolbar from '@/components/admin/AdminListToolbar';
import AdminTable, {
  AdminTableBody,
  AdminTableHead,
} from '@/components/admin/AdminTable';
import Pagination from '@/components/admin/Pagination';
import { useAuth } from '@/components/auth/AuthProvider';
import Dialog from '@/components/ui/Dialog';
import { ADMIN_PAGE_SIZE } from '@/constants/admin';
import { useAdminListQuery } from '@/hooks/useAdminListQuery';
import { useAdminListState } from '@/hooks/useAdminListState';
import { useNewOrders } from '@/hooks/useNewOrders';
import {
  ADMIN_ORDERS_REFRESH_MS,
  adminOrderListQuery,
  invalidateAdminSales,
} from '@/lib/admin-queries';
import { philippineDateTime } from '@/lib/date-format';
import { formatPhilippineMobile } from '@/lib/phone';
import { orderReference } from '@/lib/order-reference';
import { updateAdminOrder } from '@/lib/api/admin-orders';

import type {
  AdminOrder,
  GcashPaymentState,
  OrderStatus,
} from '@caffeinawa/types';

const GCASH_LABELS: Record<GcashPaymentState, string> = {
  awaiting_payment: 'Waiting for GCash',
  checking: 'GCash to check',
  not_found: 'GCash not found',
  paid: 'Paid with GCash',
  closed: 'GCash closed',
};

const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'completed',
  'cancelled',
];
const ADMIN_ORDER_ACTIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ['cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['completed'],
  completed: [],
  cancelled: [],
};

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
  }).format(value);
}

function formatStatus(status: OrderStatus): string {
  return status.replace('_', ' ');
}

export default function AdminOrdersPage() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const {
    search,
    debouncedSearch,
    setSearch,
    currentPage,
    setCurrentPage,
    resetPage,
  } = useAdminListState();
  const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>('');
  const {
    items: orders,
    meta,
    error,
    status: fetchStatus,
    isRefetchError,
  } = useAdminListQuery({
    accessToken,
    ...adminOrderListQuery({
      page: currentPage,
      search: debouncedSearch,
      status: statusFilter,
    }),
    refetchInterval: ADMIN_ORDERS_REFRESH_MS,
  });
  const { newOrderIds, hasMore, markSeen } = useNewOrders(accessToken);
  const newOrdersMessage =
    newOrderIds.size > 0
      ? `${newOrderIds.size}${hasMore ? '+' : ''} new ${newOrderIds.size === 1 ? 'order' : 'orders'}`
      : '';
  const showsNewest = currentPage === 1 && !search && !statusFilter;
  const heading = useRef<HTMLHeadingElement>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [orderToCancel, setOrderToCancel] = useState<AdminOrder | null>(null);
  const [cancelledMessage, setCancelledMessage] = useState<string | null>(null);
  const isCancelling =
    orderToCancel !== null && updatingOrderId === orderToCancel.id;
  const cancelledNotice = useRef<HTMLParagraphElement>(null);

  // A cancelled order's status control is disabled, so it cannot take focus back.
  useEffect(() => {
    if (cancelledMessage) cancelledNotice.current?.focus();
  }, [cancelledMessage]);

  function handleNewOrders() {
    if (showsNewest) {
      markSeen();
      heading.current?.focus();
      return;
    }
    // Clearing the search also returns to the first page.
    setSearch('');
    setStatusFilter('');
  }

  async function handleStatusChange(
    orderId: string,
    status: OrderStatus,
  ): Promise<boolean> {
    if (!accessToken) {
      return false;
    }
    setUpdatingOrderId(orderId);
    setUpdateError(null);
    setCancelledMessage(null);
    try {
      await updateAdminOrder(accessToken, orderId, status);
      await invalidateAdminSales(queryClient);
      return true;
    } catch (error) {
      setUpdateError(
        error instanceof Error
          ? error.message
          : 'Unable to update order status.',
      );
      await invalidateAdminSales(queryClient);
      return false;
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function confirmCancellation() {
    if (!orderToCancel) return;
    const cancelled = await handleStatusChange(orderToCancel.id, 'cancelled');
    setOrderToCancel(null);
    if (cancelled)
      setCancelledMessage(
        `${orderToCancel.customer.name}’s order is cancelled.`,
      );
  }

  return (
    <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-7xl">
        <div>
          <p className="text-sm font-medium text-cafe-muted">Workspace</p>

          <h1
            ref={heading}
            tabIndex={-1}
            className="outline-none mt-2 text-3xl font-semibold tracking-tight text-cafe-espresso"
          >
            Orders
          </h1>

          <p className="mt-3 text-cafe-muted">
            View customer orders and manage their status.
          </p>
        </div>

        {updateError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-status-error-border bg-status-error-soft px-4 py-3 text-sm text-status-error"
          >
            {updateError}
          </div>
        )}

        {cancelledMessage && (
          <p
            ref={cancelledNotice}
            role="status"
            tabIndex={-1}
            className="mt-4 rounded-lg border border-cafe-border bg-cafe-paper px-4 py-3 text-sm text-cafe-brown"
          >
            {cancelledMessage}
          </p>
        )}

        <div
          className={
            newOrdersMessage
              ? 'mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-cafe-accent bg-cafe-paper px-4 py-3'
              : undefined
          }
        >
          {/* Always present, so screen readers announce changes. */}
          <p role="status" className="text-sm font-semibold text-cafe-espresso">
            {newOrdersMessage}
          </p>
          {newOrdersMessage && (
            <button
              type="button"
              onClick={handleNewOrders}
              className="min-h-11 rounded-lg border border-cafe-input-border px-4 text-sm font-medium text-cafe-brown transition hover:bg-cafe-cream"
            >
              {showsNewest ? 'Mark as seen' : 'Show new orders'}
            </button>
          )}
        </div>

        {isRefetchError && (
          <p
            role="status"
            className="mt-4 rounded-lg border border-status-warning-border bg-status-warning-soft px-4 py-3 text-sm text-status-warning"
          >
            The list couldn&apos;t refresh and may be out of date. Trying again
            automatically.
          </p>
        )}

        <div className="mt-8 overflow-hidden rounded-xl border border-cafe-border bg-cafe-paper shadow-sm">
          <AdminListToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search by customer or reference..."
          >
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-cafe-muted">
                Status
              </span>
              <select
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value as OrderStatus | '');
                  resetPage();
                }}
                className="mt-1 rounded-lg border border-cafe-input-border bg-cafe-paper px-3 py-2 text-sm text-cafe-espresso shadow-sm"
              >
                <option value="">All statuses</option>
                {ORDER_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {formatStatus(status)}
                  </option>
                ))}
              </select>
            </label>
          </AdminListToolbar>
          <AdminListState
            // A failed refresh keeps the orders already on screen.
            status={isRefetchError ? 'success' : fetchStatus}
            error={error}
            isEmpty={orders.length === 0}
            loadingMessage="Loading orders..."
            emptyMessage="No orders found."
          >
            <div className="overflow-x-auto">
              <AdminTable>
                <AdminTableHead>
                  <tr>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-cafe-muted"
                    >
                      Customer
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-cafe-muted"
                    >
                      Reference
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-cafe-muted"
                    >
                      Items
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-cafe-muted"
                    >
                      Total
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-cafe-muted"
                    >
                      Status
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-cafe-muted"
                    >
                      Created
                    </th>
                  </tr>
                </AdminTableHead>

                <AdminTableBody>
                  {orders.map((order) => {
                    const itemCount = order.items.reduce(
                      (total, item) => total + item.quantity,
                      0,
                    );

                    return (
                      <tr key={order.id}>
                        <td className="whitespace-nowrap px-6 py-4">
                          <p className="font-medium text-cafe-espresso">
                            {order.customer.name}
                            {newOrderIds.has(order.id) && (
                              <span className="ml-2 rounded-full bg-cafe-accent px-2 py-0.5 text-xs font-semibold text-cafe-on-primary">
                                New
                              </span>
                            )}
                          </p>
                          <p className="mt-1 text-sm text-cafe-muted">
                            {order.customer.email}
                          </p>
                          {order.contactPhone && (
                            <a
                              href={`tel:${order.contactPhone}`}
                              className="mt-1 inline-block text-sm text-cafe-brown underline"
                            >
                              {formatPhilippineMobile(order.contactPhone)}
                            </a>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-6 py-4 font-mono text-sm font-semibold text-cafe-espresso">
                          {orderReference(order.id)}
                        </td>

                        <td className="whitespace-nowrap px-6 py-4 text-sm text-cafe-muted">
                          {itemCount} {itemCount === 1 ? 'item' : 'items'}
                          <ul className="mt-2 max-w-xs whitespace-normal space-y-1">
                            {order.items.map((item, index) => (
                              <li key={index}>
                                {item.quantity} ×{' '}
                                {item.drink
                                  ? drinkDescription(item.drink)
                                  : 'Drink (legacy order)'}
                              </li>
                            ))}
                          </ul>
                          {order.note && (
                            <p className="mt-2 max-w-xs whitespace-normal break-words font-medium text-cafe-espresso">
                              Note: {order.note}
                            </p>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-cafe-espresso">
                          {formatCurrency(order.total)}
                          {order.status === 'pending' &&
                            order.payment?.gcashState && (
                              <Link
                                href="/admin/payments"
                                className="mt-1 block text-sm font-normal text-cafe-brown underline"
                              >
                                {GCASH_LABELS[order.payment.gcashState]}
                              </Link>
                            )}
                        </td>

                        <td className="whitespace-nowrap px-6 py-4">
                          <select
                            value={order.status}
                            onChange={(event) => {
                              const status = event.target.value as OrderStatus;
                              if (status === 'cancelled')
                                setOrderToCancel(order);
                              else void handleStatusChange(order.id, status);
                            }}
                            disabled={
                              updatingOrderId === order.id ||
                              ADMIN_ORDER_ACTIONS[order.status].length === 0
                            }
                            className="rounded-md border border-cafe-input-border bg-cafe-paper px-3 py-2 text-sm capitalize text-cafe-brown shadow-sm outline-none transition focus:border-cafe-accent focus:ring-2 focus:ring-cafe-accent/25 disabled:cursor-not-allowed disabled:opacity-50"
                            aria-label={`Update status for ${order.customer.name}'s order ${orderReference(order.id)}`}
                          >
                            {[
                              order.status,
                              ...ADMIN_ORDER_ACTIONS[order.status],
                            ].map((status) => (
                              <option key={status} value={status}>
                                {formatStatus(status)}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="whitespace-nowrap px-6 py-4 text-sm text-cafe-muted">
                          {philippineDateTime.format(new Date(order.createdAt))}
                        </td>
                      </tr>
                    );
                  })}
                </AdminTableBody>
              </AdminTable>

              <Pagination
                currentPage={meta?.page ?? currentPage}
                totalPages={meta?.totalPages ?? 1}
                totalItems={meta?.total ?? 0}
                pageSize={meta?.pageSize ?? ADMIN_PAGE_SIZE}
                onPageChange={setCurrentPage}
              />
            </div>
          </AdminListState>
        </div>
      </div>

      <Dialog
        open={Boolean(orderToCancel)}
        onClose={() => setOrderToCancel(null)}
        title="Cancel this order?"
        description={
          orderToCancel
            ? `${orderToCancel.customer.name}’s ${formatCurrency(orderToCancel.total)} order (${orderReference(orderToCancel.id)}) will be cancelled. This can’t be undone, and any recorded payment is not refunded automatically.`
            : undefined
        }
        closeDisabled={isCancelling}
      >
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setOrderToCancel(null)}
            disabled={isCancelling}
            className="rounded-lg border border-cafe-input-border px-4 py-2.5 text-sm font-medium text-cafe-brown transition hover:bg-cafe-cream disabled:cursor-not-allowed disabled:opacity-50"
          >
            Keep order
          </button>
          <button
            type="button"
            onClick={() => void confirmCancellation()}
            disabled={isCancelling}
            className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isCancelling ? 'Cancelling...' : 'Cancel order'}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
