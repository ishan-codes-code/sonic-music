// --------------------------------------------------------------------------
// Pure playlist-sharing error readers + user messages (zero imports).
//
// Sharing failures arrive as axios errors whose `response.data` carries the
// backend `{ message, code }` body. Callers (share/publish/unpublish/save,
// the shared-preview screen) map those to user-facing copy here, so the
// wording stays identical everywhere. Unknown-safe: anything that is not an
// axios-shaped error reads as unknown (null code/status, generic message).
// --------------------------------------------------------------------------

/** Backend sharing codes (see the playlist-sharing contract). */
const SHARING_UNAVAILABLE = 'SHARING_UNAVAILABLE';
const SHARING_RATE_LIMITED = 'SHARING_RATE_LIMITED';
const SHARE_NOT_FOUND = 'SHARE_NOT_FOUND';

/** The backend `code` string, or null when the error carries none. */
export function shareErrorCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null) return null;
  const response = (error as { response?: unknown }).response;
  if (typeof response !== 'object' || response === null) return null;
  const data = (response as { data?: unknown }).data;
  if (typeof data !== 'object' || data === null) return null;
  const code = (data as { code?: unknown }).code;
  return typeof code === 'string' && code !== '' ? code : null;
}

/** The HTTP status, or null when the error carries none. */
export function shareErrorStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null) return null;
  const response = (error as { response?: unknown }).response;
  if (typeof response !== 'object' || response === null) return null;
  const status = (response as { status?: unknown }).status;
  return typeof status === 'number' && Number.isInteger(status)
    ? status
    : null;
}

/**
 * Toast wording for a share/save/publish action. `isPublish` enables the
 * empty-playlist rule: publishing with no songs is a 400, reported as
 * "Add a song first" (other actions never hit that case, so their 400s —
 * and everything unrecognized — read as the generic fallback).
 */
export function shareActionErrorMessage(
  error: unknown,
  opts?: { isPublish?: boolean },
): string {
  switch (shareErrorCode(error)) {
    case SHARING_UNAVAILABLE:
      return 'Playlist sharing is temporarily unavailable. Try again later.';
    case SHARING_RATE_LIMITED:
      return 'Too many share requests. Try again later.';
    case SHARE_NOT_FOUND:
      return 'This playlist is no longer shared';
    default:
      break;
  }
  if (opts?.isPublish && shareErrorStatus(error) === 400) {
    return 'Add a song first';
  }
  return 'Something went wrong. Try again later.';
}
