// --------------------------------------------------------------------------
// Pending admin-setup token (memory only, no dependencies).
//
// Carries the setup token from the finished setup wizard to the "Create admin
// account" signup form. Never persisted, never logged, never passed through
// route params — and bound to the server it was issued for, so it can never
// be sent to (or even read on) a different server.
//
// Lifecycle: the wizard sets it on completion without a valid session; the
// create-admin route reads it on mount; it is cleared after a successful
// signup, when leaving the flow, and on every server change.
// --------------------------------------------------------------------------

interface PendingAdminToken {
  token: string;
  serverUrl: string;
}

let pending: PendingAdminToken | null = null;

/** Store the token for `serverUrl`, replacing any previous one. */
export function setPendingAdminToken(token: string, serverUrl: string): void {
  pending = { token, serverUrl };
}

/**
 * The pending token, but only when `serverUrl` is the server it was issued
 * for. Any other server (or none) reads null — the token stays unreadable
 * rather than risk being sent to the wrong backend.
 */
export function peekPendingAdminToken(
  serverUrl: string | null,
): string | null {
  if (!pending || serverUrl === null || pending.serverUrl !== serverUrl) {
    return null;
  }
  return pending.token;
}

/** The server the pending token was issued for (test + submit-time check). */
export function peekPendingAdminTokenServerUrl(): string | null {
  return pending?.serverUrl ?? null;
}

/** Drop the pending token. Safe to call when none is stored. */
export function clearPendingAdminToken(): void {
  pending = null;
}
