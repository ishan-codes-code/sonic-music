import type { CleanedSearchResult } from '../types';

export type SearchFn = (
  query: string,
  signal?: AbortSignal,
) => Promise<CleanedSearchResult[]>;

// An aborted request is a cancellation, not a failure: the query was
// superseded (new keystrokes), so it must propagate and never trigger the
// fallback. Covers fetch DOMExceptions, axios CanceledErrors, and the signal.
function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (typeof error === 'object' && error !== null) {
    const { name, code } = error as { name?: unknown; code?: unknown };
    if (name === 'AbortError' || code === 'ERR_CANCELED') return true;
  }
  return false;
}

/**
 * Run the primary search, falling back to the secondary one when the primary
 * returns no rows or fails with a non-abort error. Search functions are
 * injected so this stays pure and unit-testable. A fallback failure
 * propagates to the caller, surfacing like a primary failure.
 */
export async function searchWithFallback(
  query: string,
  signal: AbortSignal | undefined,
  searchPrimary: SearchFn,
  searchFallback: SearchFn,
): Promise<CleanedSearchResult[]> {
  try {
    const results = await searchPrimary(query, signal);
    if (results.length > 0) return results;
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
  }
  return searchFallback(query, signal);
}
