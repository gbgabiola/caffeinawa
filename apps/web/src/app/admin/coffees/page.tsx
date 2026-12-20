'use client';
import DrinkOptionsEditor from '@/components/admin/DrinkOptionsEditor';
import { isDrinkOptions, type DrinkOptions } from '@caffeinawa/types';

import { useRef, useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';

import CoffeePhotoPicker from '@/components/admin/CoffeePhotoPicker';
import AdminListState from '@/components/admin/AdminListState';
import AdminListToolbar from '@/components/admin/AdminListToolbar';
import AdminTable, {
  AdminTableBody,
  AdminTableHead,
} from '@/components/admin/AdminTable';
import Pagination from '@/components/admin/Pagination';
import { useAuth } from '@/components/auth/AuthProvider';
import Dialog from '@/components/ui/Dialog';
import FormField from '@/components/ui/FormField';
import { ADMIN_PAGE_SIZE } from '@/constants/admin';
import { useAdminListQuery } from '@/hooks/useAdminListQuery';
import { useAdminListState } from '@/hooks/useAdminListState';
import {
  createAdminCoffee,
  deleteAdminCoffee,
  getAdminCoffees,
  updateAdminCoffee,
  getCoffeeImageUploadStatus,
  uploadAdminCoffeeImage,
} from '@/lib/api/admin-coffees';

import type { Coffee, CoffeeCategory } from '@caffeinawa/types';

const CATEGORY_LABELS: Record<CoffeeCategory, string> = {
  coffee: 'Coffee',
  matcha: 'Matcha',
  non_coffee: 'Non-coffee',
};
const COFFEE_CATEGORIES: CoffeeCategory[] = ['coffee', 'matcha', 'non_coffee'];

interface CoffeeFormState {
  options: DrinkOptions | null;
  name: string;
  description: string;
  category: CoffeeCategory;
  price: string;
  available: boolean;
  imageUrl: string;
}

const EMPTY_COFFEE_FORM: CoffeeFormState = {
  options: null,
  name: '',
  description: '',
  category: 'coffee',
  price: '',
  available: true,
  imageUrl: '',
};
const FORM_CONTROL_CLASS_NAME =
  'mt-2 w-full rounded-lg border border-cafe-input-border bg-cafe-paper px-3 py-2 text-sm text-cafe-espresso shadow-sm outline-none placeholder:text-cafe-muted focus:border-cafe-accent focus:ring-2 focus:ring-cafe-accent/25';

export default function AdminCoffeesPage() {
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
  const [categoryFilter, setCategoryFilter] = useState<CoffeeCategory | ''>('');
  const [availableFilter, setAvailableFilter] = useState('');
  const {
    items: coffees,
    meta,
    error,
    status: fetchStatus,
  } = useAdminListQuery({
    accessToken,
    queryKey: [
      'admin',
      'coffees',
      {
        page: currentPage,
        pageSize: ADMIN_PAGE_SIZE,
        search: debouncedSearch,
        category: categoryFilter,
        available: availableFilter,
      },
    ],
    queryFn: (token) =>
      getAdminCoffees(token, {
        page: currentPage,
        pageSize: ADMIN_PAGE_SIZE,
        search: debouncedSearch,
        ...(categoryFilter ? { category: categoryFilter } : {}),
        ...(availableFilter ? { available: availableFilter === 'true' } : {}),
      }),
  });
  const [isCreating, setIsCreating] = useState(false);
  const [editingCoffeeId, setEditingCoffeeId] = useState<string | null>(null);
  const [form, setForm] = useState<CoffeeFormState>(EMPTY_COFFEE_FORM);
  const [editorKey, setEditorKey] = useState(0);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const saving = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [coffeePendingDeletion, setCoffeePendingDeletion] =
    useState<Coffee | null>(null);
  const [deletingCoffeeId, setDeletingCoffeeId] = useState<string | null>(null);

  const editingCoffee = coffees.find((coffee) => coffee.id === editingCoffeeId);

  const hasChanges =
    Boolean(imageFile) ||
    (editingCoffee
      ? JSON.stringify(form.options) !==
          JSON.stringify(editingCoffee.options ?? null) ||
        form.name.trim() !== editingCoffee.name.trim() ||
        form.description.trim() !== editingCoffee.description.trim() ||
        form.category !== editingCoffee.category ||
        Number(form.price) !== editingCoffee.price ||
        form.available !== editingCoffee.available ||
        form.imageUrl.trim() !== (editingCoffee.imageUrl ?? '').trim()
      : false);

  function resetForm() {
    setImageFile(null);
    setForm(EMPTY_COFFEE_FORM);
    setIsCreating(false);
    setEditingCoffeeId(null);
    setSaveError(null);
    setSaveSuccess(null);
  }

  function startCreating() {
    setEditorKey((value) => value + 1);
    setImageFile(null);
    setForm(EMPTY_COFFEE_FORM);
    setIsCreating(true);
    setEditingCoffeeId(null);
    setSaveError(null);
    setSaveSuccess(null);
  }

  function startEditing(coffee: Coffee) {
    setEditorKey((value) => value + 1);
    setImageFile(null);
    setForm({
      options: coffee.options ?? null,
      name: coffee.name,
      description: coffee.description,
      category: coffee.category,
      price: String(coffee.price),
      available: coffee.available,
      imageUrl: coffee.imageUrl ?? '',
    });

    setEditingCoffeeId(coffee.id);
    setIsCreating(false);
    setSaveError(null);
    setSaveSuccess(null);
  }

  async function handleSave() {
    if (!accessToken || saving.current) {
      return;
    }

    const name = form.name.trim();
    const description = form.description.trim();
    const imageUrl = form.imageUrl.trim();
    const price = Number(form.price);

    if (editingCoffeeId && !hasChanges) {
      return;
    }

    if (!name || !description) {
      setSaveError('Name and description are required.');
      setSaveSuccess(null);
      return;
    }

    if (!Number.isFinite(price) || price < 0) {
      setSaveError('Price must be a valid non-negative number.');
      setSaveSuccess(null);
      return;
    }

    if (form.options && !isDrinkOptions(form.options)) {
      setSaveError(
        'Set both size prices, at least one temperature, and complete add-on details.',
      );
      return;
    }
    saving.current = true;
    setIsSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    try {
      if (imageFile) {
        const status = await getCoffeeImageUploadStatus(accessToken);
        if (!status.enabled)
          throw new Error(
            'Photo uploads are not configured. You can still use an image URL.',
          );
      }
      const input = {
        options: form.options,
        name,
        description,
        category: form.category,
        price,
        available: form.available,
        ...(imageUrl ? { imageUrl } : {}),
      };
      const saved = editingCoffeeId
        ? await updateAdminCoffee(accessToken, editingCoffeeId, input)
        : await createAdminCoffee(accessToken, input);
      if (imageFile) {
        // Keep the committed ID if the separate photo operation fails.
        setEditingCoffeeId(saved.id);
        setIsCreating(false);
        try {
          await uploadAdminCoffeeImage(accessToken, saved.id, imageFile);
        } catch (error) {
          await queryClient.invalidateQueries({
            queryKey: ['admin', 'coffees'],
          });
          throw new Error(
            `Drink saved, but photo upload failed. ${error instanceof Error ? error.message : 'Retry the photo upload.'}`,
          );
        }
      }
      await queryClient.invalidateQueries({ queryKey: ['admin', 'coffees'] });
      resetForm();
      setSaveSuccess(
        editingCoffeeId
          ? 'Drink updated successfully.'
          : 'Drink created successfully.',
      );
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : 'Unable to save coffee.',
      );
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  function requestDelete(coffee: Coffee) {
    setCoffeePendingDeletion(coffee);
    setSaveError(null);
    setSaveSuccess(null);
  }

  async function confirmDelete() {
    if (!accessToken || !coffeePendingDeletion) {
      return;
    }

    const coffee = coffeePendingDeletion;

    setDeletingCoffeeId(coffee.id);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      await deleteAdminCoffee(accessToken, coffee.id);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'coffees'] });
      if (editingCoffeeId === coffee.id) {
        resetForm();
      }
      setSaveSuccess('Coffee deleted successfully.');
      setCoffeePendingDeletion(null);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : 'Unable to delete coffee.',
      );
    } finally {
      setDeletingCoffeeId(null);
    }
  }

  return (
    <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium text-cafe-muted">Workspace</p>

            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cafe-espresso">
              Drinks
            </h1>

            <p className="mt-3 text-cafe-muted">
              Create, edit, and manage the coffee menu.
            </p>
          </div>

          {!isCreating && !editingCoffeeId && (
            <button
              type="button"
              onClick={startCreating}
              className="rounded-lg bg-cafe-primary px-4 py-2.5 text-sm font-medium text-cafe-on-primary transition hover:bg-cafe-primary-hover"
            >
              Add Drink
            </button>
          )}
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

        {(isCreating || editingCoffeeId) && (
          <section className="mt-8 rounded-xl border border-cafe-border bg-cafe-paper p-6 shadow-sm">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-cafe-espresso">
                  {editingCoffeeId ? 'Edit Coffee' : 'Add Drink'}
                </h2>

                <p className="mt-1 text-sm text-cafe-muted">
                  {editingCoffeeId
                    ? 'Update the selected coffee.'
                    : 'Add a new coffee to the menu.'}
                </p>
              </div>
            </div>

            <div className="mt-6 grid gap-5 md:grid-cols-2">
              <FormField htmlFor="coffee-name" label="Name">
                <input
                  id="coffee-name"
                  type="text"
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  className={FORM_CONTROL_CLASS_NAME}
                />
              </FormField>

              <FormField htmlFor="coffee-category" label="Category">
                <select
                  id="coffee-category"
                  value={form.category}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      category: event.target.value as CoffeeCategory,
                      options:
                        event.target.value === 'non_coffee' && current.options
                          ? { ...current.options, addOns: [] }
                          : current.options,
                    }))
                  }
                  className={FORM_CONTROL_CLASS_NAME}
                >
                  {COFFEE_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {CATEGORY_LABELS[category]}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField htmlFor="coffee-price" label="Price">
                <input
                  id="coffee-price"
                  disabled={!!form.options}
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.price}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      price: event.target.value,
                    }))
                  }
                  className={FORM_CONTROL_CLASS_NAME}
                />
              </FormField>

              <DrinkOptionsEditor
                value={form.options}
                allowAddOns={form.category !== 'non_coffee'}
                disabled={isSaving}
                legacyPrice={Number(form.price)}
                onChange={(options) =>
                  setForm((current) => ({
                    ...current,
                    options,
                    price: String(options.price12oz),
                  }))
                }
              />

              <CoffeePhotoPicker
                key={editorKey}
                file={imageFile}
                imageUrl={form.imageUrl}
                disabled={isSaving}
                onSelect={setImageFile}
              />

              <FormField htmlFor="coffee-image-url" label="Image URL">
                <input
                  id="coffee-image-url"
                  disabled={isSaving || Boolean(imageFile)}
                  type="url"
                  value={form.imageUrl}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      imageUrl: event.target.value,
                    }))
                  }
                  placeholder="https://..."
                  className={FORM_CONTROL_CLASS_NAME}
                />
              </FormField>

              <div className="md:col-span-2">
                <FormField htmlFor="coffee-description" label="Description">
                  <textarea
                    id="coffee-description"
                    rows={4}
                    value={form.description}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    className={FORM_CONTROL_CLASS_NAME}
                  />
                </FormField>
              </div>

              <label className="flex items-center gap-3 md:col-span-2">
                <input
                  type="checkbox"
                  checked={form.available}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      available: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-cafe-input-border"
                />

                <span className="text-sm font-medium text-cafe-brown">
                  Available for customers
                </span>
              </label>
            </div>

            <div className="mt-6 flex gap-2">
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={isSaving || (Boolean(editingCoffeeId) && !hasChanges)}
                className="rounded-lg bg-cafe-primary px-4 py-2.5 text-sm font-medium text-cafe-on-primary transition hover:bg-cafe-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSaving
                  ? 'Saving...'
                  : editingCoffeeId
                    ? 'Save Changes'
                    : 'Create Drink'}
              </button>

              <button
                type="button"
                onClick={resetForm}
                disabled={isSaving}
                className="rounded-lg border border-cafe-input-border px-4 py-2.5 text-sm font-medium text-cafe-brown transition hover:bg-cafe-cream disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </section>
        )}

        <div className="mt-8 overflow-hidden rounded-xl border border-cafe-border bg-cafe-paper shadow-sm">
          <AdminListToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search by coffee name or description..."
          >
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-cafe-muted">
                Category
              </span>
              <select
                value={categoryFilter}
                onChange={(event) => {
                  setCategoryFilter(event.target.value as CoffeeCategory | '');
                  resetPage();
                }}
                className="mt-1 rounded-lg border border-cafe-input-border bg-cafe-paper px-3 py-2 text-sm text-cafe-espresso shadow-sm"
              >
                <option value="">All categories</option>
                {COFFEE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {CATEGORY_LABELS[category]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-cafe-muted">
                Availability
              </span>
              <select
                value={availableFilter}
                onChange={(event) => {
                  setAvailableFilter(event.target.value);
                  resetPage();
                }}
                className="mt-1 rounded-lg border border-cafe-input-border bg-cafe-paper px-3 py-2 text-sm text-cafe-espresso shadow-sm"
              >
                <option value="">All</option>
                <option value="true">Available</option>
                <option value="false">Unavailable</option>
              </select>
            </label>
          </AdminListToolbar>
          <AdminListState
            status={fetchStatus}
            error={error}
            isEmpty={coffees.length === 0}
            loadingMessage="Loading coffees..."
            emptyMessage="No coffees found."
          >
            <div className="overflow-x-auto">
              <AdminTable>
                <AdminTableHead>
                  <tr>
                    <th className="px-6 py-3 font-medium text-cafe-muted">
                      Name
                    </th>
                    <th className="px-6 py-3 font-medium text-cafe-muted">
                      Category
                    </th>
                    <th className="px-6 py-3 font-medium text-cafe-muted">
                      Price
                    </th>
                    <th className="px-6 py-3 font-medium text-cafe-muted">
                      Availability
                    </th>
                    <th className="px-6 py-3 font-medium text-cafe-muted">
                      Actions
                    </th>
                  </tr>
                </AdminTableHead>

                <AdminTableBody>
                  {coffees.map((coffee) => (
                    <tr key={coffee.id}>
                      <td className="px-6 py-4 align-top">
                        <div>
                          <p className="font-medium text-cafe-espresso">
                            {coffee.name}
                          </p>

                          <p className="mt-1 max-w-md text-xs text-cafe-muted">
                            {coffee.description}
                          </p>
                        </div>
                      </td>

                      <td className="px-6 py-4 align-top">
                        <span className="rounded-full bg-cafe-soft px-2.5 py-1 text-xs font-medium text-cafe-brown">
                          {CATEGORY_LABELS[coffee.category]}
                        </span>
                      </td>

                      <td className="px-6 py-4 align-top font-medium text-cafe-espresso">
                        ₱{coffee.price.toFixed(2)}
                      </td>

                      <td className="px-6 py-4 align-top">
                        <span
                          className={
                            coffee.available
                              ? 'rounded-full bg-status-success-soft px-2.5 py-1 text-xs font-medium text-status-success'
                              : 'rounded-full bg-cafe-soft px-2.5 py-1 text-xs font-medium text-cafe-muted'
                          }
                        >
                          {coffee.available ? 'Available' : 'Unavailable'}
                        </span>
                      </td>

                      <td className="px-6 py-4 align-top">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => startEditing(coffee)}
                            className="rounded-lg border border-cafe-input-border px-3 py-2 text-xs font-medium text-cafe-brown transition hover:bg-cafe-cream"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => requestDelete(coffee)}
                            disabled={deletingCoffeeId === coffee.id}
                            className="rounded-lg border border-status-error-border px-3 py-2 text-xs font-medium text-status-error transition hover:bg-status-error-soft disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {deletingCoffeeId === coffee.id
                              ? 'Deleting...'
                              : 'Delete'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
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
      {coffeePendingDeletion && (
        <Dialog
          open={Boolean(coffeePendingDeletion)}
          onClose={() => setCoffeePendingDeletion(null)}
          title="Delete coffee?"
          description={
            coffeePendingDeletion
              ? `Are you sure you want to delete ${coffeePendingDeletion.name}? This action cannot be undone.`
              : undefined
          }
          closeDisabled={Boolean(deletingCoffeeId)}
        >
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setCoffeePendingDeletion(null)}
              disabled={Boolean(deletingCoffeeId)}
              className="rounded-lg border border-cafe-input-border px-4 py-2.5 text-sm font-medium text-cafe-brown transition hover:bg-cafe-cream disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={confirmDelete}
              disabled={Boolean(deletingCoffeeId)}
              className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {deletingCoffeeId ? 'Deleting...' : 'Delete Coffee'}
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
