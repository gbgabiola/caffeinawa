const ORDER_REFERENCE = /^[0-9a-f]{8}(?:-[0-9a-f-]*)?$/i;

// Staff see an order by the first eight characters of its ID. Returns the ID
// prefix to search for, or null when the text is not a reference or an ID.
// Shorter text is ignored because names such as "Abe" also begin order IDs.
export function orderIdPrefix(search: string): string | null {
  return ORDER_REFERENCE.test(search) ? search.toLowerCase() : null;
}
