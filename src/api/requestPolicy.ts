// --------------------------------------------------------------------------
// apiClient request policy (pure, no dependencies).
//
// Single place deciding which requests skip the 401 refresh flow and which
// skip the global success/error toasts. apiClient imports these; the node:test
// suite next to this file executes the EXACT predicates the interceptor runs.
// --------------------------------------------------------------------------

/** True for the login request (relative or absolute URL). */
export function isLoginRequest(url: string | undefined): boolean {
  return typeof url === 'string' && url.includes('/auth/login');
}

/** True for the token-refresh request (relative or absolute URL). */
export function isRefreshRequest(url: string | undefined): boolean {
  return typeof url === 'string' && url.includes('/auth/refresh');
}

/** True for the signup request (relative or absolute URL). */
export function isSignupRequest(url: string | undefined): boolean {
  return typeof url === 'string' && url.includes('/auth/signup');
}

/** True for admin user-management requests (list + per-user actions). */
export function isAdminUsersRequest(url: string | undefined): boolean {
  return typeof url === 'string' && url.includes('/admin/users');
}

/** True for the listening-history token request (relative or absolute URL). */
export function isHistoryTokenRequest(url: string | undefined): boolean {
  return typeof url === 'string' && url.includes('/auth/history-token');
}

/** True for fire-and-forget taste signals (relative or absolute URL). */
export function isTasteSignalRequest(url: string | undefined): boolean {
  return typeof url === 'string' && url.includes('/listening/taste-signal');
}

/** True for song-lyrics fetches (`/song/:id/lyrics`, relative or absolute URL). */
export function isLyricsRequest(url: string | undefined): boolean {
  return (
    typeof url === 'string' &&
    url.includes('/song/') &&
    url.endsWith('/lyrics')
  );
}

/**
 * True when a 401 must NOT enter the token refresh flow. Login carries no
 * session yet, so refreshing would replace the server's error (bad password,
 * pending approval) with a refresh failure — the original error must reach
 * the screen instead. The refresh request itself must also skip: its 401
 * means the session is gone, and refreshing again from the interceptor
 * would only repeat the same failing call before rejecting. Every other
 * 401 keeps the existing refresh behavior.
 */
export function shouldSkipRefresh(url: string | undefined): boolean {
  return isLoginRequest(url) || isRefreshRequest(url);
}

/**
 * True when a success toast must NOT be shown. Signup's server message is
 * shown once by the signup hook on the login screen; the admin users screen
 * shows action results inline. Taste signals are fire-and-forget: a toast
 * would misattribute background work to the user's tap. Everything else
 * keeps the global toast.
 */
export function shouldSuppressSuccessToast(url: string | undefined): boolean {
  return (
    isSignupRequest(url) ||
    isAdminUsersRequest(url) ||
    isTasteSignalRequest(url)
  );
}

/**
 * True when an error toast must NOT be shown. Login/signup errors render
 * inline in the form, and admin user errors render inline on the users
 * screen — a toast as well would show the same message twice. History-token
 * fetches are silent background maintenance: a failure (old backend, second
 * 401, network) keeps the old token and retries later, never toast. Taste
 * signals are fire-and-forget for the same reason: never toast. Lyrics
 * failures render inline in the lyrics view (a 503 gets a Retry button, a
 * 404 reads as "no lyrics"), so a global toast would double-report them.
 * Shared-playlist preview/save failures render inline (preview screen) or
 * as a mapped toast (save flow) for the same reason.
 */
export function shouldSuppressErrorToast(url: string | undefined): boolean {
  return (
    isLoginRequest(url) ||
    isSignupRequest(url) ||
    isAdminUsersRequest(url) ||
    isHistoryTokenRequest(url) ||
    isTasteSignalRequest(url) ||
    isLyricsRequest(url) ||
    isSharedPlaylistRequest(url)
  );
}

/** Shared-playlist endpoints (`/playlist/shared/...preview|save`). */
export function isSharedPlaylistRequest(url: string | undefined): boolean {
  return !!url && url.includes("/playlist/shared/");
}

/**
 * Backend sharing error codes (`{ message, code }` body): publish/unpublish
 * share the PATCH /playlist/:id URL with plain edits, so those failures
 * cannot be suppressed by URL — callers map recognized codes to user-facing
 * messages themselves, and the global error toast stays silent for them.
 */
const SHARING_ERROR_CODES: ReadonlySet<string> = new Set([
  "SHARING_UNAVAILABLE",
  "SHARING_RATE_LIMITED",
  "SHARE_NOT_FOUND",
]);

export function isSharingErrorCode(code: unknown): boolean {
  return typeof code === "string" && SHARING_ERROR_CODES.has(code);
}
