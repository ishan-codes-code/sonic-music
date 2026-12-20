// --------------------------------------------------------------------------
// Pending deep-link target: the one in-app destination a cold-start (or
// login-interrupted) link resolves to, captured at URL-parse time so the
// boot/auth guards can redirect to it instead of their hard-coded fallbacks.
//
// Neutral home (like shareLinkBase.ts): +native-intent records here, the
// root AuthGuard reads/consumes here, and neither feature owns link routing.
// Zero imports, so the node:test suite beside this file runs standalone.
//
// Capture is shape-based, not a validity proof: /p/<id> must match the
// backend share-id contract (exactly 10 ASCII alphanumerics — the preview
// screen re-validates anyway), while /song/<id> only needs a non-empty
// segment because song validity also depends on the ?source= query the
// resolver screen checks (it fails safe to /home with a toast). Remote
// album links /collections/<id>?isRemote=true capture the same way (the
// query must mark the album remote; plain /collections/<id> records
// nothing). Anything else — app screens, notification taps, garbage —
// records nothing.
// --------------------------------------------------------------------------

let pendingTarget: string | null = null;

/** Last recorded link target, if any (cleared once consumed). */
export function getPendingDeepLinkTarget(): string | null {
  return pendingTarget;
}

/** Record (or, with null, clear) the pending link target. Never throws. */
export function setPendingDeepLinkTarget(target: string | null): void {
  pendingTarget = target;
}

/** Drop the pending link target. */
export function clearPendingDeepLinkTarget(): void {
  pendingTarget = null;
}

/** Backend share-id shape: exactly 10 ASCII alphanumerics. */
const PLAYLIST_SHARE_ID_PATTERN = /^[A-Za-z0-9]{10}$/;

/**
 * Split an incoming system path into a route path + query string, accepting
 * the bare in-app form (`/p/<id>`), the https share link, and the sonic://
 * custom-scheme link (host or path style). Returns null for anything else.
 * Never throws.
 */
function splitLinkPath(href: string): { path: string; query: string } | null {
  const trimmed = href.trim();
  if (!trimmed) return null;
  const sonicMatch = /^sonic:\/\/([^/?#]*)([^?#]*)(\?[^#]*)?$/i.exec(trimmed);
  if (sonicMatch) {
    const path = `/${sonicMatch[1]}${sonicMatch[2]}`.replace(/\/+/g, '/');
    return { path, query: sonicMatch[3] ?? '' };
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    const httpsMatch = /^https:\/\/[^/?#]+([^?#]*)(\?[^#]*)?$/i.exec(trimmed);
    if (!httpsMatch) return null;
    return { path: httpsMatch[1] || '/', query: httpsMatch[2] ?? '' };
  }
  if (!trimmed.startsWith('/')) return null;
  const bareMatch = /^([^?#]*)(\?[^#]*)?$/.exec(trimmed);
  if (!bareMatch) return null;
  return { path: bareMatch[1] || '/', query: bareMatch[2] ?? '' };
}

/** Decode one URL segment; null when empty or malformed. */
function cleanSegment(segment: string): string | null {
  let decoded = segment;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    return null;
  }
  return decoded ? decoded : null;
}

/**
 * Drop a malformed preview-only `it` param from a song link's query (the
 * app ignores `it` entirely; only a digits value is a well-formed iTunes
 * id). Every other param passes through untouched, so `?source=ytm&it=abc`
 * still resolves by the youtube id exactly like `?source=ytm`.
 */
function sanitizeSongQuery(query: string): string {
  if (!query) return query;
  const body = query.startsWith('?') ? query.slice(1) : query;
  const kept = body.split('&').filter((part) => {
    const eq = part.indexOf('=');
    const key = eq === -1 ? part : part.slice(0, eq);
    if (key !== 'it') return true;
    const value = eq === -1 ? '' : part.slice(eq + 1);
    return /^\d+$/.test(value);
  });
  return kept.length ? `?${kept.join('&')}` : '';
}

/**
 * Map an incoming system URL onto the in-app link target (`/p/<id>`,
 * `/song/<id>`, or a remote album `/collections/<id>?isRemote=true`, query
 * preserved — except a malformed song `it` param, which is dropped), or
 * null when the URL is none of those. Pure; never throws.
 */
export function extractDeepLinkTarget(href: unknown): string | null {
  if (typeof href !== 'string') return null;
  const split = splitLinkPath(href);
  if (!split) return null;
  const path = split.path.replace(/\/+$/g, '') || '/';

  const playlistMatch = /^\/(?:p|playlist)\/([^/]+)$/.exec(path);
  if (playlistMatch) {
    const id = cleanSegment(playlistMatch[1]);
    if (!id || !PLAYLIST_SHARE_ID_PATTERN.test(id)) return null;
    return `/p/${encodeURIComponent(id)}${split.query}`;
  }
  const songMatch = /^\/song\/([^/]+)$/.exec(path);
  if (songMatch) {
    const id = cleanSegment(songMatch[1]);
    if (!id) return null;
    return `/song/${encodeURIComponent(id)}${sanitizeSongQuery(split.query)}`;
  }
  const albumMatch = /^\/collections\/([^/]+)$/.exec(path);
  if (albumMatch) {
    const id = cleanSegment(albumMatch[1]);
    if (!id) return null;
    if (!/(?:^|[?&])isRemote=true(?:&|$)/.test(split.query)) return null;
    return `/collections/${encodeURIComponent(id)}${split.query}`;
  }
  return null;
}
