'use client';

import { useEffect, useRef, useState } from 'react';

// Each search runs a count and a page query on the API, so wait for a pause
// in typing instead of querying on every keystroke.
export const ADMIN_SEARCH_DELAY_MS = 300;

interface UseAdminListStateOptions {
  initialPage?: number;
  initialSearch?: string;
}

export function useAdminListState({
  initialPage = 1,
  initialSearch = '',
}: UseAdminListStateOptions = {}) {
  const [search, setSearchState] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [currentPage, setCurrentPageState] = useState(initialPage);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function applySearch(value: string) {
    // Reset the page with the query it belongs to, so the old search is not
    // fetched again for page one.
    setDebouncedSearch(value);
    setCurrentPageState(initialPage);
  }

  function setSearch(value: string) {
    setSearchState(value);
    clearTimeout(timer.current);
    if (value.trim()) {
      timer.current = setTimeout(
        () => applySearch(value),
        ADMIN_SEARCH_DELAY_MS,
      );
    } else {
      // Clearing is deliberate, often alongside other filters: apply at once.
      applySearch(value);
    }
  }

  function setCurrentPage(page: number) {
    setCurrentPageState(Math.max(1, page));
  }

  function resetPage() {
    setCurrentPageState(initialPage);
  }

  return {
    search,
    debouncedSearch,
    setSearch,
    currentPage,
    setCurrentPage,
    resetPage,
  };
}
