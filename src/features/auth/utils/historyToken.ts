import { getSessionGeneration } from '@/features/server/utils/sessionGeneration';
import { useServerStore } from '@/features/server/store/serverStore';
import { authApi } from '../api/auth.api';
import { ensureFreshToken } from './tokenManager';
import { tokenStorage } from './tokenStorage';
import {
  isHistoryTokenResponseCurrent,
  selectProgressSyncToken,
  shouldRefreshHistoryToken,
} from './historyTokenPolicy';

// --------------------------------------------------------------------------
// Listening-history token lifecycle.
//
// The native player's progress-sync header carries a long-lived history
// token (`POST /auth/history-token`, valid 30 days) instead of the 15-minute
// access token, so background progress sync keeps working with no app
// interaction. The access token stays the credential for every normal API
// request; when no usable history token exists (old backend, fetch failure)
// the header falls back to it — the old behavior.
//
// Fetch triggers (all via `useProgressSyncAuth`, mounted only while
// authenticated): mount (covers after-login + app-start-signed-in) and every
// return to the foreground. A fetch runs only when the stored token is
// missing or within 7 days of expiry.
//
// Failure discipline: failures never log out and never toast (the endpoint
// is in the error-toast suppression list). The 401 missing-sessionId case is
// handled by the apiClient interceptor itself — refresh, then retry once —
// so this module contains no refresh implementation of its own. Any other
// failure keeps the old token and retries at the next foreground/app start.
// --------------------------------------------------------------------------

let inFlight: Promise<void> | null = null;
// Generation that owns the in-flight fetch (consulted only while inFlight
// is set). A new session never awaits the old session's fetch — it starts
// its own (the stale one discards its response via the checks below).
let inFlightGeneration = 0;

async function pushToken(token: string | null): Promise<void> {
  // Lazy: the playback hook imports the auth store, which imports this
  // module for the session-end clear — a static import would cycle (same
  // discipline as apiClient/tokenManager -> authStore).
  const { setProgressSyncToken } = await import(
    '@/features/playback/hooks/useProgressSyncAuth'
  );
  await setProgressSyncToken(token);
}

/**
 * Pushes the currently stored credentials into the native progress-sync
 * header: usable history token first, access token fallback, cleared when
 * signed out or credential-less. Reads are always current (never a fetch
 * response), and the status guard keeps a signed-out session from
 * re-applying a token its own logout just cleared.
 */
export async function restoreProgressSyncToken(): Promise<void> {
  try {
    // Lazy (see pushToken): authStore -> this module for clearProgressSyncHeader.
    const { useAuthStore } = await import('../store/authStore');
    if (useAuthStore.getState().status !== 'authenticated') {
      await pushToken(null);
      return;
    }
    const [historyToken, accessToken] = await Promise.all([
      tokenStorage.getHistoryToken(),
      tokenStorage.getAccessToken(),
    ]);
    await pushToken(selectProgressSyncToken(historyToken, accessToken));
  } catch {
    // Header restore must never break its caller (mount sync, player recreate).
  }
}

/**
 * Clears the native progress-sync header. Fire-and-forget safe (never
 * throws): called directly from every session end in the auth store, which
 * the unmounted hook's cleanup cannot observe.
 */
export function clearProgressSyncHeader(): void {
  void pushToken(null).catch(() => {});
}

async function doEnsureHistoryToken(): Promise<void> {
  // Capture the session identity (generation + URL) in one synchronous
  // block — the same discipline as the token refresh paths. Every await
  // below yields, so currency is re-checked before the save and every apply.
  // The URL comes from the runtime server store, never a baked constant.
  const fetchGeneration = getSessionGeneration();
  const fetchUrl = useServerStore.getState().serverUrl;
  const isCurrent = () =>
    isHistoryTokenResponseCurrent(
      { generation: fetchGeneration, serverUrl: fetchUrl },
      {
        generation: getSessionGeneration(),
        serverUrl: useServerStore.getState().serverUrl,
      },
    );
  // Lazy (see pushToken): read once, consulted synchronously below.
  const { useAuthStore } = await import('../store/authStore');
  const isLive = () =>
    isCurrent() && useAuthStore.getState().status === 'authenticated';

  try {
    const stored = await tokenStorage.getHistoryToken();
    if (!isLive()) return;

    if (!shouldRefreshHistoryToken(stored)) {
      // Fresh enough: no network. Re-assert the header from current storage
      // (cheap self-heal after a player recreate that raced this fetch).
      await restoreProgressSyncToken();
      return;
    }

    // Fetch with a current access token. Its own expiry is handled here; a
    // 401 for a missing sessionId is handled inside the POST below by the
    // apiClient interceptor (refresh, then retry once).
    const accessToken = await ensureFreshToken();
    if (!isLive()) return;
    if (!accessToken) {
      // No session to fetch with: keep the old token, retry later.
      return;
    }

    let historyToken: string;
    try {
      ({ historyToken } = await authApi.historyToken());
    } catch {
      // Old backend (404), second 401, or network failure: keep the old
      // token (or access fallback) and retry at the next foreground or app
      // start. Silent by design — no logout, no toast.
      if (!isLive()) return;
      await restoreProgressSyncToken();
      return;
    }

    if (!isLive()) {
      // Response from an old session or server: don't save, apply, or keep.
      return;
    }
    // Generation-validated, serialized write: skipped (false) if a switch
    // landed first, so Server A's token can never overwrite the new
    // session's credentials. Ordered with every other token mutation.
    const saved = await tokenStorage.saveHistoryTokenIfCurrent(
      historyToken,
      fetchGeneration,
    );
    if (!saved || !isLive()) {
      // Skipped as stale, or the session ended inside the save: a blind
      // push here could re-apply a token the new session's clear just
      // removed, so exit and let the next trigger re-read current storage.
      return;
    }
    // Re-read (don't push the response): a switch inside the save wiped
    // storage via its own ordered clear, and restore observes exactly that.
    await restoreProgressSyncToken();
  } catch {
    // Best-effort maintenance: any failure keeps the old token and retries
    // at the next foreground or app start. Never throws, never toasts.
  }
}

/**
 * Fetches a history token when needed (missing or within 7 days of expiry)
 * and pushes the resolved header. Concurrent callers share one fetch per
 * session; a new session never awaits the old session's fetch.
 */
export async function ensureHistoryToken(): Promise<void> {
  if (inFlight && inFlightGeneration === getSessionGeneration()) {
    return inFlight;
  }
  const ownerGeneration = getSessionGeneration();
  inFlightGeneration = ownerGeneration;
  inFlight = doEnsureHistoryToken().finally(() => {
    // Only the current owner releases the shared promise: a stale fetch
    // settling after a takeover must not clear a newer fetch.
    if (inFlightGeneration === ownerGeneration) {
      inFlight = null;
    }
  });
  return inFlight;
}
