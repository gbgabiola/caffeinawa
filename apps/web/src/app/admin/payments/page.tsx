'use client';

import { useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';

import AdminListState from '@/components/admin/AdminListState';
import AdminListToolbar from '@/components/admin/AdminListToolbar';
import AdminTable, {
  AdminTableBody,
  AdminTableHead,
} from '@/components/admin/AdminTable';
import Pagination from '@/components/admin/Pagination';
import { useAuth } from '@/components/auth/AuthProvider';
import { ADMIN_PAGE_SIZE } from '@/constants/admin';
import { useAdminListQuery } from '@/hooks/useAdminListQuery';
import { useAdminListState } from '@/hooks/useAdminListState';
import { invalidateAdminSales } from '@/lib/admin-queries';
import { philippineDateTime } from '@/lib/date-format';
import { orderReference } from '@/lib/order-reference';
import {
  getAdminPayments,
  markAdminPaymentAsPaid,
} from '@/lib/api/admin-payments';

import type { PaymentProvider, PaymentStatus } from '@caffeinawa/types';

const currencyFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
});

function formatProvider(provider: PaymentProvider): string {
  return provider === 'paymongo' ? 'PayMongo' : 'Cash';
}

function formatStatus(status: PaymentStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function statusClasses(status: PaymentStatus): string {
  switch (status) {
    case 'paid':
      return 'bg-status-success-soft text-status-success';
    case 'failed':
      return 'bg-status-error-soft text-status-error';
    case 'cancelled':
      return 'bg-cafe-soft text-cafe-brown';
    case 'expired':
      return 'bg-status-warning-soft text-status-warning';
    case 'pending':
    default:
      return 'bg-status-warning-soft text-status-warning';
  }
}

export default function AdminPaymentsPage() {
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
  const [providerFilter, setProviderFilter] = useState<PaymentProvider | ''>(
    '',
  );
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | ''>('');
  const {
    items: payments,
    meta,
    error,
    status: fetchStatus,
  } = useAdminListQuery({
    accessToken,
    queryKey: [
      'admin',
      'payments',
      {
        page: currentPage,
        pageSize: ADMIN_PAGE_SIZE,
        search: debouncedSearch,
        provider: providerFilter,
        status: statusFilter,
      },
    ],
    queryFn: (token) =>
      getAdminPayments(token, {
        page: currentPage,
        pageSize: ADMIN_PAGE_SIZE,
        search: debouncedSearch,
        ...(providerFilter ? { provider: providerFilter } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      }),
  });
  const [updatingPaymentId, setUpdatingPaymentId] = useState<string | null>(
    null,
  );
  const [updateError, setUpdateError] = useState<string | null>(null);
  async function handleMarkAsPaid(paymentId: string) {
    if (!accessToken) {
      return;
    }

    setUpdatingPaymentId(paymentId);
    setUpdateError(null);

    try {
      await markAdminPaymentAsPaid(accessToken, paymentId);
      await invalidateAdminSales(queryClient);
    } catch (error) {
      setUpdateError(
        error instanceof Error
          ? error.message
          : 'Unable to mark payment as paid.',
      );
    } finally {
      setUpdatingPaymentId(null);
    }
  }

  const hasActiveFilters = Boolean(
    search.trim() || providerFilter || statusFilter,
  );
  return (
    <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-7xl">
        <div>
          <p className="text-sm font-medium text-cafe-muted">Workspace</p>

          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cafe-espresso">
            Payments
          </h1>

          <p className="mt-3 text-cafe-muted">
            Monitor payment status and confirm cash payments.
          </p>
        </div>

        {updateError && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-status-error-border bg-status-error-soft px-4 py-3 text-sm text-status-error"
          >
            {updateError}
          </div>
        )}

        <div className="mt-8 overflow-hidden rounded-xl border border-cafe-border bg-cafe-paper shadow-sm">
          <AdminListToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search by customer, coffee or reference..."
          >
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-cafe-muted">
                Provider
              </span>
              <select
                value={providerFilter}
                onChange={(event) => {
                  setProviderFilter(event.target.value as PaymentProvider | '');
                  resetPage();
                }}
                className="mt-1 rounded-lg border border-cafe-input-border bg-cafe-paper px-3 py-2 text-sm text-cafe-espresso shadow-sm"
              >
                <option value="">All providers</option>
                <option value="cash">Cash</option>
                <option value="paymongo">PayMongo</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-cafe-muted">
                Status
              </span>
              <select
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value as PaymentStatus | '');
                  resetPage();
                }}
                className="mt-1 rounded-lg border border-cafe-input-border bg-cafe-paper px-3 py-2 text-sm text-cafe-espresso shadow-sm"
              >
                <option value="">All statuses</option>
                {(
                  [
                    'pending',
                    'paid',
                    'failed',
                    'expired',
                    'cancelled',
                  ] as PaymentStatus[]
                ).map((status) => (
                  <option key={status} value={status}>
                    {formatStatus(status)}
                  </option>
                ))}
              </select>
            </label>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setProviderFilter('');
                  setStatusFilter('');
                  resetPage();
                }}
                className="self-end rounded-lg border border-cafe-input-border bg-cafe-paper px-3 py-2 text-sm font-medium text-cafe-brown transition hover:bg-cafe-soft focus:outline-none focus:ring-2 focus:ring-cafe-accent/25"
              >
                Clear filters
              </button>
            )}
          </AdminListToolbar>
          <AdminListState
            status={fetchStatus}
            error={error}
            isEmpty={payments.length === 0}
            loadingMessage="Loading payments..."
            emptyMessage="No payments found."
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
                      Order
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-cafe-muted"
                    >
                      Payment method
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-cafe-muted"
                    >
                      Amount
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
                      Paid
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-cafe-muted"
                    >
                      Action
                    </th>
                  </tr>
                </AdminTableHead>

                <AdminTableBody>
                  {payments.map((payment) => {
                    const itemCount = payment.order.items.reduce(
                      (total, item) => total + item.quantity,
                      0,
                    );

                    const itemSummary = payment.order.items
                      .map((item) => `${item.quantity}× ${item.coffeeName}`)
                      .join(', ');

                    return (
                      <tr key={payment.id}>
                        <td className="whitespace-nowrap px-6 py-4">
                          <p className="font-medium text-cafe-espresso">
                            {payment.order.customer.name}
                          </p>
                          <p className="mt-1 text-sm text-cafe-muted">
                            {payment.order.customer.email}
                          </p>
                        </td>

                        <td className="px-6 py-4">
                          <p className="font-mono text-sm font-semibold text-cafe-espresso">
                            {orderReference(payment.orderId)}
                          </p>
                          <p className="mt-1 font-medium text-cafe-espresso">
                            {itemCount} {itemCount === 1 ? 'item' : 'items'}
                          </p>
                          <p className="mt-1 max-w-xs text-sm text-cafe-muted">
                            {itemSummary}
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-6 py-4">
                          <p className="font-medium text-cafe-espresso">
                            {formatProvider(payment.provider)}
                          </p>
                          <p className="mt-1 text-xs text-cafe-muted">
                            Created{' '}
                            {philippineDateTime.format(
                              new Date(payment.createdAt),
                            )}
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-cafe-espresso">
                          {currencyFormatter.format(payment.amount)}
                        </td>

                        <td className="whitespace-nowrap px-6 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusClasses(payment.status)}`}
                          >
                            {formatStatus(payment.status)}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-6 py-4 text-sm text-cafe-muted">
                          {payment.paidAt
                            ? philippineDateTime.format(
                                new Date(payment.paidAt),
                              )
                            : '—'}
                        </td>

                        <td className="whitespace-nowrap px-6 py-4">
                          {payment.provider === 'cash' &&
                          payment.status === 'pending' ? (
                            <button
                              type="button"
                              onClick={() => void handleMarkAsPaid(payment.id)}
                              disabled={updatingPaymentId === payment.id}
                              className="rounded-md bg-cafe-primary px-3 py-2 text-sm font-medium text-cafe-on-primary transition hover:bg-cafe-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {updatingPaymentId === payment.id
                                ? 'Updating...'
                                : 'Mark as paid'}
                            </button>
                          ) : (
                            <span className="text-sm text-cafe-muted">—</span>
                          )}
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
    </main>
  );
}
