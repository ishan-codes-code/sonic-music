// Which query the search request actually runs for.
//
// While the user is typing, the debounced value lags behind on purpose. But
// once the input is cleared there is nothing to debounce toward: the active
// query drops to '' immediately so a quick close/reopen can never show
// stale results under an empty input. Pure and unit-tested.

export function getActiveQuery(query: string, debouncedQuery: string): string {
  return query.trim() ? debouncedQuery : '';
}
