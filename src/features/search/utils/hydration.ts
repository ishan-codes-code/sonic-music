// Ordering rules for AsyncStorage hydration, shared by the search caches.
//
// A slice starts unhydrated at its default. Hydration applies the stored
// value only when the user has not written first: a write that lands before
// hydration completes wins, and the late-arriving stored value is dropped
// (it is stale — the write already persisted the newer value).
//
// A missing key is a successful read (the default stands); only a success
// marks the slice hydrated. A failed read leaves the state untouched so a
// later hydrate() call retries it.
//
// Pure and unit-tested; the zustand store applies these transitions inside
// set() updaters so the userTouched check always sees the latest state.

export type HydrationState<T> = {
  value: T;
  hydrated: boolean;
  userTouched: boolean;
};

export type StoredRead<T> =
  | { ok: true; value: T | undefined }
  | { ok: false };

export function createHydrationState<T>(defaultValue: T): HydrationState<T> {
  return { value: defaultValue, hydrated: false, userTouched: false };
}

export function applyHydratedValue<T>(
  state: HydrationState<T>,
  read: StoredRead<T>,
): HydrationState<T> {
  if (!read.ok) {
    return state;
  }
  if (state.userTouched) {
    return { ...state, hydrated: true };
  }
  return {
    value: read.value === undefined ? state.value : read.value,
    hydrated: true,
    userTouched: false,
  };
}

export function applyUserValue<T>(
  state: HydrationState<T>,
  value: T,
): HydrationState<T> {
  return { ...state, value, userTouched: true };
}
