'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import type { CoffeeCategory } from '@caffeinawa/types';

import { CoffeeGrid } from '@/components/coffee/CoffeeGrid';
import FloatingCart from '@/components/coffee/FloatingCart';
import MenuCartSync from '@/components/coffee/MenuCartSync';
import QueryProvider from '@/components/providers/QueryProvider';
import LoadingStatus from '@/components/ui/LoadingStatus';
import StoreOrderingNotice from '@/features/store/StoreOrderingNotice';
import { getMenu } from '@/lib/api/menu';
import { userErrorMessage } from '@/lib/user-error';

const categories: {
  value: CoffeeCategory | 'all';
  label: string;
}[] = [
  { value: 'all', label: 'All drinks' },
  { value: 'coffee', label: 'Coffee' },
  { value: 'matcha', label: 'Matcha' },
  { value: 'non_coffee', label: 'Non-coffee' },
];

function MenuContent() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CoffeeCategory | 'all'>('all');

  const menuQuery = useQuery({
    queryKey: ['menu'],
    queryFn: getMenu,
    staleTime: 30_000,
  });

  const coffees = menuQuery.data ?? [];
  const normalizedSearch = search.trim().toLowerCase();

  const filteredCoffees = coffees.filter((coffee) => {
    const matchesCategory = category === 'all' || coffee.category === category;

    const searchableText = [
      coffee.name,
      coffee.description,
      coffee.category.replaceAll('_', ' '),
    ]
      .join(' ')
      .toLowerCase();

    return matchesCategory && searchableText.includes(normalizedSearch);
  });

  const hasFilters = category !== 'all' || search.length > 0;

  function clearFilters() {
    setSearch('');
    setCategory('all');
  }

  return (
    <main className="flex-1 bg-cafe-cream pb-20 text-cafe-espresso">
      <header className="mx-auto max-w-7xl px-5 pt-8 sm:px-8 sm:pt-12">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-cafe-accent">
          Caffeinawa
        </p>
        <h1 className="mt-2 font-display text-4xl tracking-[-0.04em] sm:text-5xl">
          Our menu
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-cafe-muted">
          Choose your drink, size and available extras. Photos are illustrative.
        </p>
      </header>

      <section
        id="coffee-menu"
        aria-labelledby="menu-heading"
        className="mx-auto max-w-7xl scroll-mt-6 px-5 py-9 sm:px-8 sm:py-12"
      >
        <div className="mb-6">
          <StoreOrderingNotice />
        </div>

        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <h2
            id="menu-heading"
            className="font-display text-3xl tracking-[-0.04em] sm:text-4xl"
          >
            Find your favorite
          </h2>

          <div className="relative w-full sm:max-w-sm">
            <label htmlFor="menu-search" className="sr-only">
              Search the menu
            </label>

            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-cafe-muted"
            >
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="m16 16 4 4" strokeLinecap="round" />
            </svg>

            <input
              id="menu-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search the menu"
              className="min-h-12 w-full rounded-full border border-cafe-border bg-cafe-paper py-3 pl-12 pr-4 text-base text-cafe-espresso placeholder:text-cafe-muted sm:text-sm"
            />
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter drinks by category"
          className="mt-6 flex gap-2 overflow-x-auto pb-3"
        >
          {categories.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={category === item.value}
              onClick={() => setCategory(item.value)}
              className={`min-h-11 shrink-0 rounded-full border px-5 text-sm font-medium transition-colors ${
                category === item.value
                  ? 'border-cafe-accent bg-cafe-accent text-cafe-on-primary'
                  : 'border-cafe-border bg-transparent text-cafe-brown hover:border-cafe-accent hover:bg-cafe-paper'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {menuQuery.isPending ? (
          <LoadingStatus className="mt-6 rounded-2xl border border-cafe-border bg-cafe-paper px-6 py-16 text-center text-sm text-cafe-muted">
            Brewing up the menu...
          </LoadingStatus>
        ) : menuQuery.isError ? (
          <div className="mt-6 rounded-2xl border border-status-error-border bg-cafe-paper p-8">
            <h3 className="font-display text-2xl">
              We couldn&apos;t load the menu
            </h3>

            <p role="alert" className="mt-3 text-sm text-status-error">
              {userErrorMessage(
                menuQuery.error,
                'The menu is unavailable right now. Try again in a moment.',
              )}
            </p>

            <button
              type="button"
              disabled={menuQuery.isFetching}
              onClick={() => void menuQuery.refetch()}
              className="mt-5 min-h-11 rounded-full bg-cafe-primary px-5 text-sm font-semibold text-cafe-on-primary hover:bg-cafe-primary-hover disabled:opacity-50"
            >
              {menuQuery.isFetching ? 'Trying again...' : 'Try again'}
            </button>
          </div>
        ) : (
          <>
            <div className="mb-5 mt-3 flex min-h-11 items-center justify-between gap-4">
              <p role="status" className="text-sm text-cafe-muted">
                {filteredCoffees.length}{' '}
                {filteredCoffees.length === 1 ? 'drink' : 'drinks'}
                {hasFilters ? ' matching your selection' : ' to explore'}
              </p>

              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="min-h-11 shrink-0 text-sm font-semibold text-cafe-accent underline underline-offset-4"
                >
                  Clear filters
                </button>
              )}
            </div>

            {coffees.length === 0 ? (
              <div className="rounded-2xl border border-cafe-border bg-cafe-paper px-6 py-16 text-center">
                <h3 className="font-display text-2xl">
                  The menu is taking a little break
                </h3>

                <p className="mt-3 text-sm leading-6 text-cafe-muted">
                  No drinks have been added yet. Please check back soon.
                </p>
              </div>
            ) : filteredCoffees.length === 0 ? (
              <div className="rounded-2xl border border-cafe-border bg-cafe-paper px-6 py-16 text-center">
                <h3 className="font-display text-2xl">No drinks found</h3>

                <p className="mt-3 text-sm leading-6 text-cafe-muted">
                  Try another search or explore the full menu.
                </p>

                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-5 min-h-11 rounded-full border border-cafe-border px-5 text-sm font-semibold hover:bg-cafe-soft"
                >
                  Show all drinks
                </button>
              </div>
            ) : (
              <CoffeeGrid coffees={filteredCoffees} />
            )}
          </>
        )}
      </section>
    </main>
  );
}

export default function MenuPage() {
  return (
    <QueryProvider>
      <MenuCartSync />
      <MenuContent />
      <FloatingCart />
    </QueryProvider>
  );
}
