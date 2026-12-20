/**
 * Pure share-link helpers for songs (no native imports, safe for node:test).
 *
 * Song links carry an EXTERNAL id only — never the backend's internal UUID:
 *   {SHARE_LINK_BASE}/song/{ytId}?source=ytm&it={itunesId}  (both known)
 *   {SHARE_LINK_BASE}/song/{ytId}?source=ytm                 (youtubeId only)
 *   {SHARE_LINK_BASE}/song/{itunesId}?source=itunes          (iTunes id only)
 *
 * Identity rule: a usable `youtubeId` (11-char video id) wins and shares as
 * `source=ytm`; otherwise a usable iTunes id (digits) shares as
 * `source=itunes`. Anything else yields no identity and the caller hides
 * Share instead of sending a link the receiver could not resolve.
 *
 * When both ids are known, the iTunes id rides along as `it` — preview-only
 * metadata so the web preview page can render a rich card. The YouTube id
 * stays the identity the app resolves; the app ignores `it` entirely, and
 * an invalid/missing iTunes id simply omits it. No lookup at share time:
 * only ids the caller's row already holds are carried.
 */

/** Public web host for share links. Must match the Android intent-filter host
 * in `app.json` (`android.intentFilters`) so tapping a shared link opens the
 * app, and the website route that renders `/song/:id` pages. This is the
 * app's universal-link identity — deliberately NOT `MEDIA_URL` (the backend
 * API host), which matches no intent filter. See `docs/SELF_HOST_IMPACT.md`. */
// Relative, not `@/`: tsc does not rewrite `@/` in test emit, so the
// node:test suite beside this module needs relative paths.
import { SHARE_LINK_BASE } from '../../../lib/shareLinkBase';

export type ShareSource = 'itunes' | 'ytm';

export interface ShareTarget {
  source: ShareSource;
  id: string;
  /** Preview-only iTunes track id (`&it=` on ytm links); absent otherwise. */
  itunesId?: string;
  trackName: string;
}

const ITUNES_ID_RE = /^\d+$/;
const YTM_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function isValidShareId(
  source: ShareSource,
  id: unknown,
): id is string {
  if (typeof id !== 'string') return false;
  const trimmed = id.trim();
  if (!trimmed) return false;
  return source === 'ytm'
    ? YTM_ID_RE.test(trimmed)
    : ITUNES_ID_RE.test(trimmed);
}

export function buildShareUrl(
  source: ShareSource,
  id: string,
  itunesId?: string | null,
): string {
  const base = `${SHARE_LINK_BASE}/song/${encodeURIComponent(id.trim())}?source=${source}`;
  // `it` is ytm-only preview metadata: never on itunes links (their id
  // already is the iTunes id), and dropped unless it is a valid digits id.
  if (source === 'ytm' && isValidShareId('itunes', itunesId)) {
    return `${base}&it=${encodeURIComponent(itunesId.trim())}`;
  }
  return base;
}

/**
 * Identity input for the picker. `externalId` is the iTunes track id — never
 * a backend UUID and never a video id. Callers map their own row shape onto
 * these two fields (search rows: `youtubeId ?? id` for ytm, `id` for itunes).
 * When both are valid, the picker keeps the youtubeId as identity and also
 * carries `externalId` as the preview-only `itunesId`.
 */
export type ShareableSong = {
  youtubeId?: string | null;
  externalId?: string | null;
};

export function pickShareIdentity(
  song: ShareableSong,
): { source: ShareSource; id: string; itunesId?: string } | null {
  if (
    typeof song.youtubeId === 'string' &&
    isValidShareId('ytm', song.youtubeId)
  ) {
    const target: { source: ShareSource; id: string; itunesId?: string } = {
      source: 'ytm',
      id: song.youtubeId.trim(),
    };
    if (
      typeof song.externalId === 'string' &&
      isValidShareId('itunes', song.externalId)
    ) {
      target.itunesId = song.externalId.trim();
    }
    return target;
  }
  if (
    typeof song.externalId === 'string' &&
    isValidShareId('itunes', song.externalId)
  ) {
    return { source: 'itunes', id: song.externalId.trim() };
  }
  return null;
}
