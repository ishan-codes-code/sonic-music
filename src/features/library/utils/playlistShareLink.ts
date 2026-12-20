// Pure playlist share-link helpers: build the /p/<shareId> URL, validate a
// share id, and parse one back out of the https and sonic:// link forms
// (plus the system intent-mapper below). Only import is the shared link
// base — relative, not `@/`: tsc does not rewrite `@/` in test emit, so
// node:test needs relative paths. Tests execute the EXACT helpers the app
// runs.

import { SHARE_LINK_BASE } from '../../../lib/shareLinkBase';

/** Backend share-id shape: exactly 10 ASCII alphanumerics. */
const PLAYLIST_SHARE_ID_PATTERN = /^[A-Za-z0-9]{10}$/;

/**
 * System-path forms that name a shared playlist: the sonic:// custom-scheme
 * link (host or path style) and bare /playlist/<id> paths. Query strings
 * and fragments are ignored; the id may still be malformed (validated by
 * the caller or the preview screen).
 */
const PLAYLIST_SYSTEM_PATH_PATTERN =
  /^(?:sonic:\/\/)?\/?playlist\/([^/?#]+)\/?(?:[?#].*)?$/;

/** True for a well-formed share id (exactly 10 ASCII alphanumerics). */
export function isValidPlaylistShareId(id: unknown): id is string {
  return typeof id === 'string' && PLAYLIST_SHARE_ID_PATTERN.test(id);
}

/**
 * `https://music-sonic.vercel.app/p/<shareId>` (callers validate first).
 * When the issuing server URL is known it rides along as `?issuer=`: the
 * preview/save endpoints live on the recipient's configured server, so the
 * link must name the deployment that issued it — a recipient connected
 * elsewhere gets an explicit wrong-server screen instead of a misleading
 * "no longer shared". Absent (unknown issuer), the bare link is built.
 */
export function buildPlaylistShareUrl(
  shareId: string,
  issuerServerUrl?: string | null,
): string {
  const base = `${SHARE_LINK_BASE}/p/${encodeURIComponent(shareId.trim())}`;
  const issuer = issuerServerUrl?.trim();
  return issuer ? `${base}?issuer=${encodeURIComponent(issuer)}` : base;
}

/** Decode one URL segment and keep it only when it is a valid share id. */
function cleanShareIdSegment(segment: string): string | null {
  let id = segment;
  try {
    id = decodeURIComponent(segment);
  } catch {
    return null;
  }
  return isValidPlaylistShareId(id) ? id : null;
}

/**
 * Parse a share id back out of a playlist link. Accepts the https form on
 * the exact share host (`/p/<id>`, trailing slash/query/fragment ignored)
 * and the sonic:// forms (`sonic://playlist/<id>`, path/bare variants).
 * Anything else — wrong host, wrong path, malformed id — reads null.
 */
export function parsePlaylistShareId(href: unknown): string | null {
  if (typeof href !== 'string') return null;
  const trimmed = href.trim();
  if (!trimmed) return null;

  const httpsPrefix = `${SHARE_LINK_BASE}/p/`;
  if (trimmed.startsWith(httpsPrefix)) {
    const segment = trimmed.slice(httpsPrefix.length).split(/[/?#]/, 1)[0];
    return segment ? cleanShareIdSegment(segment) : null;
  }

  const systemMatch = PLAYLIST_SYSTEM_PATH_PATTERN.exec(trimmed);
  if (systemMatch?.[1]) {
    return cleanShareIdSegment(systemMatch[1]);
  }
  return null;
}

/**
 * Map an incoming system URL onto the shared-preview route (`/p/<id>`), or
 * null to leave it unchanged. Redirects loosely — even malformed ids — so
 * the preview screen (not a dead route) reports those as no-longer-shared.
 * Never throws.
 */
export function playlistSystemRedirect(href: unknown): string | null {
  if (typeof href !== 'string') return null;
  const trimmed = href.trim();
  if (!trimmed) return null;
  const match = PLAYLIST_SYSTEM_PATH_PATTERN.exec(trimmed);
  if (!match?.[1]) return null;
  let id = match[1];
  try {
    id = decodeURIComponent(id);
  } catch {
    return null;
  }
  if (!id) return null;
  return `/p/${encodeURIComponent(id)}`;
}
