// --------------------------------------------------------------------------
// History-token policy (pure, no dependencies).
//
// Decides when the long-lived listening-history token (`POST
// /auth/history-token`, valid 30 days, accepted only by
// `POST /listening/progress-sync`) needs a refresh, whether a stored one may
// still be sent, and which token the native progress-sync header carries.
// `historyToken.ts` imports these; the node:test suite next to this file
// executes the EXACT predicates the sync flow runs.
// --------------------------------------------------------------------------

/**
 * Refresh the history token when it is missing, undecodable, or expires
 * within this window. 7 days of a 30-day lifetime leaves ample retry room:
 * a failed fetch keeps the old token and retries at the next foreground or
 * app start, long before expiry.
 */
export const HISTORY_TOKEN_REFRESH_WINDOW_MS =
  7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Extracts the expiration timestamp (in ms) from a raw JWT string.
 * Returns null if the token is malformed or has no numeric `exp` claim.
 * Mirrors `tokenManager.getTokenExpiryMs`; kept separate so this module stays
 * dependency-free and runnable under node:test (`atob` exists on Hermes and
 * on node >= 16).
 */
export function getHistoryTokenExpiryMs(token: string): number | null {
  try {
    const payloadB64 = token.split('.')[1];
    if (!payloadB64) return null;

    const json = atob(payloadB64.replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(json) as { exp?: number };

    if (typeof payload.exp !== 'number') return null;

    return payload.exp * 1000; // JWT exp is in seconds; convert to ms
  } catch {
    return null;
  }
}

/**
 * True when a history-token fetch is needed: no stored token, an
 * undecodable one (freshness unverifiable — fetch a verifiable one), or one
 * expiring within the refresh window.
 */
export function shouldRefreshHistoryToken(
  storedToken: string | null,
  nowMs: number = Date.now(),
): boolean {
  if (!storedToken) return true;
  const expiryMs = getHistoryTokenExpiryMs(storedToken);
  if (expiryMs === null) return true;
  return expiryMs - nowMs < HISTORY_TOKEN_REFRESH_WINDOW_MS;
}

/**
 * True when the stored history token may be sent: present and not expired.
 * An undecodable token is trusted (graceful degradation, mirroring
 * `ensureFreshToken`); only a provably expired token is withheld.
 */
export function isHistoryTokenUsable(
  storedToken: string | null,
  nowMs: number = Date.now(),
): boolean {
  if (!storedToken) return false;
  const expiryMs = getHistoryTokenExpiryMs(storedToken);
  if (expiryMs === null) return true;
  return nowMs < expiryMs;
}

/**
 * Selects the native progress-sync header value: the usable history token
 * first; otherwise the access token (old behavior — keeps progress sync
 * working against backends without the endpoint); otherwise null (clear).
 * An expired history token is never sent.
 */
export function selectProgressSyncToken(
  historyToken: string | null,
  accessToken: string | null,
  nowMs: number = Date.now(),
): string | null {
  if (isHistoryTokenUsable(historyToken, nowMs)) {
    return historyToken;
  }
  return accessToken ?? null;
}

/** Session identity captured around a history-token fetch. */
export interface HistoryTokenSession {
  generation: number;
  serverUrl: string | null;
}

/**
 * True when a history-token response is still current: same session
 * generation and same server URL as when the fetch started. A response from
 * an old session or server must not be saved, applied, or kept.
 */
export function isHistoryTokenResponseCurrent(
  captured: HistoryTokenSession,
  current: HistoryTokenSession,
): boolean {
  return (
    captured.generation === current.generation &&
    captured.serverUrl === current.serverUrl
  );
}
