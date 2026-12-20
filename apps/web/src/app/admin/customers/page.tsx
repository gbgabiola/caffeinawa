'use client';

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
import { ADMIN_PAGE_SIZE } from '@/constants/admin';
import { useAdminListQuery } from '@/hooks/useAdminListQuery';
import { useAdminListState } from '@/hooks/useAdminListState';
import { invalidateAdminSales } from '@/lib/admin-queries';
import {
  getAdminCustomers,
  updateAdminCustomer,
} from '@/lib/api/admin-customers';

import type { AdminCustomer } from '@caffeinawa/types';

interface CustomerFormState {
  name: string;
  email: string;
}

const EMPTY_CUSTOMER_FORM: CustomerFormState = {
  name: '',
  email: '',
};

export default function AdminCustomersPage() {
  const { accessToken, customer: viewer } = useAuth();
  const queryClient = useQueryClient();
  const { search, debouncedSearch, setSearch, currentPage, setCurrentPage } =
    useAdminListState();
  const {
    items: customers,
    meta,
    error,
    status: fetchStatus,
  } = useAdminListQuery({
    accessToken,
    queryKey: [
      'admin',
      'customers',
      { page: currentPage, pageSize: ADMIN_PAGE_SIZE, search: debouncedSearch },
    ],
    queryFn: (token) =>
      getAdminCustomers(token, {
        page: currentPage,
        pageSize: ADMIN_PAGE_SIZE,
        search: debouncedSearch,
      }),
  });
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(
    null,
  );
  const [form, setForm] = useState<CustomerFormState>(EMPTY_CUSTOMER_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const editingCustomer = customers.find(
    (customer) => customer.id === editingCustomerId,
  );
  // Edit, Save and Cancel unmount when pressed, so focus is moved deliberately
  // instead of falling back to the top of the page.
  const nameInput = useRef<HTMLInputElement>(null);
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  const returnFocusTo = useRef<string | null>(null);

  useEffect(() => {
    if (editingCustomerId) nameInput.current?.focus();
  }, [editingCustomerId]);

  useEffect(() => {
    const customerId = returnFocusTo.current;
    if (!customerId || editingCustomerId) return;
    returnFocusTo.current = null;
    // A saved customer can leave the filtered page; focus then stays put.
    editButtons.current.get(customerId)?.focus();
  });

  const hasChanges = editingCustomer
    ? form.name.trim() !== editingCustomer.name.trim() ||
      form.email.trim() !== editingCustomer.email.trim()
    : false;

  function startEditing(customer: AdminCustomer) {
    setEditingCustomerId(customer.id);
    setForm({
      name: customer.name,
      email: customer.email,
    });
    setSaveError(null);
    setSaveSuccess(null);
  }

  function cancelEditing() {
    returnFocusTo.current = editingCustomerId;
    setEditingCustomerId(null);
    setForm(EMPTY_CUSTOMER_FORM);
    setSaveError(null);
    setSaveSuccess(null);
  }

  async function handleSave() {
    if (!accessToken || !editingCustomerId || !hasChanges) {
      return;
    }

    const name = form.name.trim();
    const email = form.email.trim();
    if (!name || !email) {
      setSaveError('Name and email are required.');
      setSaveSuccess(null);
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      await updateAdminCustomer(accessToken, editingCustomerId, {
        name,
        email,
      });
      await invalidateAdminSales(queryClient);
      returnFocusTo.current = editingCustomerId;
      setEditingCustomerId(null);
      setForm(EMPTY_CUSTOMER_FORM);
      setSaveError(null);
      setSaveSuccess('Customer updated successfully.');
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : 'Unable to update customer.',
      );
      // The disabled Save button loses focus while saving; resume at the form.
      nameInput.current?.focus();
    } finally {
      setIsSaving(false);
    }
  }
  return (
    <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-6xl">
        <div>
          <p className="text-sm font-medium text-cafe-muted">Workspace</p>

          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cafe-espresso">
            Customers
          </h1>

          <p className="mt-3 text-cafe-muted">
            View and manage registered Caffeinawa customers.
          </p>
        </div>

        {/* Kept mounted so screen readers announce each new message. */}
        <div role="status">
          {saveSuccess && (
            <div className="mt-6 rounded-lg border border-status-success-border bg-status-success-soft px-4 py-3 text-sm text-status-success">
              {saveSuccess}
            </div>
          )}
        </div>

        {saveError && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-status-error-border bg-status-error-soft px-4 py-3 text-sm text-status-error"
          >
            {saveError}
          </div>
        )}

        <div className="mt-8 overflow-hidden rounded-xl border border-cafe-border bg-cafe-paper shadow-sm">
          <AdminListToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search by name or email..."
          />
          <AdminListState
            status={fetchStatus}
            error={error}
            isEmpty={customers.length === 0}
            loadingMessage="Loading customers..."
            emptyMessage="No customers found."
          >
            <div className="overflow-x-auto">
              <AdminTable>
                <AdminTableHead>
                  <tr>
                    <th className="px-6 py-3 font-medium text-cafe-muted">
                      Name
                    </th>
                    <th className="px-6 py-3 font-medium text-cafe-muted">
                      Email
                    </th>
                    <th className="px-6 py-3 font-medium text-cafe-muted">
                      Role
                    </th>
                    <th className="px-6 py-3 font-medium text-cafe-muted">
                      Actions
                    </th>
                  </tr>
                </AdminTableHead>

                <AdminTableBody>
                  {customers.map((customer) => {
                    const isEditing = editingCustomerId === customer.id;

                    return (
                      <tr key={customer.id}>
                        <td className="px-6 py-4 align-top">
                          {isEditing ? (
                            <input
                              ref={nameInput}
                              type="text"
                              value={form.name}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  name: event.target.value,
                                }))
                              }
                              className="w-full rounded-lg border border-cafe-input-border bg-cafe-paper px-3 py-2 text-sm text-cafe-espresso shadow-sm outline-none placeholder:text-cafe-muted focus:border-cafe-accent focus:ring-2 focus:ring-cafe-accent/25"
                              aria-label="Customer name"
                            />
                          ) : (
                            <span className="font-medium text-cafe-espresso">
                              {customer.name}
                            </span>
                          )}
                        </td>

                        <td className="px-6 py-4 align-top">
                          {isEditing ? (
                            <div>
                              <input
                                type="email"
                                readOnly={
                                  viewer?.emailVerificationRequired === true
                                }
                                title={
                                  viewer?.emailVerificationRequired
                                    ? 'Email changes must be verified from the customer Account.'
                                    : undefined
                                }
                                value={form.email}
                                onChange={(event) =>
                                  setForm((current) => ({
                                    ...current,
                                    email: event.target.value,
                                  }))
                                }
                                className="w-full rounded-lg border border-cafe-input-border bg-cafe-paper px-3 py-2 text-sm text-cafe-espresso shadow-sm outline-none placeholder:text-cafe-muted focus:border-cafe-accent focus:ring-2 focus:ring-cafe-accent/25"
                                aria-label="Customer email"
                              />
                              {viewer?.emailVerificationRequired && (
                                <p className="mt-2 text-xs text-cafe-muted">
                                  The customer must confirm email changes from
                                  Account.
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-cafe-muted">
                              {customer.email}
                            </span>
                          )}
                        </td>

                        <td className="px-6 py-4 align-top">
                          <span className="rounded-full bg-cafe-soft px-2.5 py-1 text-xs font-medium text-cafe-brown">
                            {customer.role}
                          </span>
                        </td>

                        <td className="px-6 py-4 align-top">
                          {isEditing ? (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => void handleSave()}
                                disabled={isSaving || !hasChanges}
                                className="rounded-lg bg-cafe-primary px-3 py-2 text-xs font-medium text-cafe-on-primary transition hover:bg-cafe-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {isSaving ? 'Saving...' : 'Save'}
                              </button>

                              <button
                                type="button"
                                onClick={cancelEditing}
                                disabled={isSaving}
                                className="rounded-lg border border-cafe-input-border px-3 py-2 text-xs font-medium text-cafe-brown transition hover:bg-cafe-cream disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              ref={(button) => {
                                if (button)
                                  editButtons.current.set(customer.id, button);
                                return () => {
                                  editButtons.current.delete(customer.id);
                                };
                              }}
                              type="button"
                              aria-label={`Edit ${customer.name}`}
                              onClick={() => startEditing(customer)}
                              className="rounded-lg border border-cafe-input-border px-3 py-2 text-xs font-medium text-cafe-brown transition hover:bg-cafe-cream"
                            >
                              Edit
                            </button>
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
