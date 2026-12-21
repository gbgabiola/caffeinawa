export const CONNECTION_ERROR_MESSAGE =
  'We couldn’t reach Caffeinawa. Check your connection and try again.';

// fetch rejects with a TypeError, such as "Failed to fetch", when a request
// never reaches the API. Show plain guidance instead of the browser's wording.
export function userErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof TypeError) return CONNECTION_ERROR_MESSAGE;
  return error instanceof Error && error.message ? error.message : fallback;
}
