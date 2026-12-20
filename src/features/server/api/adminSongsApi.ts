// --------------------------------------------------------------------------
// Admin songs API (authenticated Manage Songs screen).
//
// Bearer-authenticated through the shared apiClient, which callers INJECT:
// this module must never import apiClient, SecureStore, or any native module
// itself, so it stays dependency-free and runnable under node:test (same
// discipline as adminStorageApi). Contract: docs/contracts/admin-songs.md.
// --------------------------------------------------------------------------

import type { StorageMode } from './serverValidation';

export type AdminSongSort = 'largest' | 'least-recent';

export interface AdminSongEntry {
  youtubeId: string;
  songId: string | null;
  title: string | null;
  artists: string[];
  image: string | null;
  sizeBytes: number;
  lastPlayedAt: string | null;
}

export interface AdminSongsList {
  mode: StorageMode;
  totalCount: number;
  totalBytes: number;
  songs: AdminSongEntry[];
}

/** Minimal authenticated HTTP surface (axios-compatible). */
export interface AdminSongsHttpClient {
  get<T>(url: string, config?: { timeout?: number }): Promise<{ data: T }>;
  delete<T>(url: string, config?: { timeout?: number }): Promise<{ data: T }>;
}

// The shared client defaults to 5 minutes; admin calls fail faster so the
// list stays usable and deletes resolve promptly.
export const ADMIN_SONGS_GET_TIMEOUT_MS = 15_000;
export const ADMIN_SONGS_DELETE_TIMEOUT_MS = 30_000;

// --------------------------------------------------------------------------
// Parsing
// --------------------------------------------------------------------------

export function parseAdminSongEntry(data: unknown): AdminSongEntry | null {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return null;
  }
  const record = data as {
    youtubeId?: unknown;
    songId?: unknown;
    title?: unknown;
    artists?: unknown;
    image?: unknown;
    sizeBytes?: unknown;
    lastPlayedAt?: unknown;
  };
  if (typeof record.youtubeId !== 'string' || !record.youtubeId) {
    return null;
  }
  if (
    record.songId !== null &&
    record.songId !== undefined &&
    typeof record.songId !== 'string'
  ) {
    return null;
  }
  if (
    record.title !== null &&
    record.title !== undefined &&
    typeof record.title !== 'string'
  ) {
    return null;
  }
  if (
    !Array.isArray(record.artists) ||
    record.artists.some((entry) => typeof entry !== 'string')
  ) {
    return null;
  }
  if (
    record.image !== null &&
    record.image !== undefined &&
    typeof record.image !== 'string'
  ) {
    return null;
  }
  if (
    typeof record.sizeBytes !== 'number' ||
    !Number.isFinite(record.sizeBytes) ||
    record.sizeBytes < 0
  ) {
    return null;
  }
  // lastPlayedAt is display-only: accept any string (invalid dates render as
  // "Never played") so one bad timestamp never rejects the whole list.
  if (
    record.lastPlayedAt !== null &&
    record.lastPlayedAt !== undefined &&
    typeof record.lastPlayedAt !== 'string'
  ) {
    return null;
  }
  return {
    youtubeId: record.youtubeId,
    songId: typeof record.songId === 'string' ? record.songId : null,
    title: typeof record.title === 'string' ? record.title : null,
    artists: [...record.artists],
    image: typeof record.image === 'string' ? record.image : null,
    sizeBytes: record.sizeBytes,
    lastPlayedAt:
      typeof record.lastPlayedAt === 'string' ? record.lastPlayedAt : null,
  };
}

export function parseAdminSongsList(data: unknown): AdminSongsList | null {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return null;
  }
  const record = data as {
    mode?: unknown;
    totalCount?: unknown;
    totalBytes?: unknown;
    songs?: unknown;
  };
  if (record.mode !== 'local' && record.mode !== 'r2') {
    return null;
  }
  if (
    typeof record.totalCount !== 'number' ||
    !Number.isInteger(record.totalCount) ||
    record.totalCount < 0
  ) {
    return null;
  }
  if (
    typeof record.totalBytes !== 'number' ||
    !Number.isFinite(record.totalBytes) ||
    record.totalBytes < 0
  ) {
    return null;
  }
  if (!Array.isArray(record.songs)) {
    return null;
  }
  const songs: AdminSongEntry[] = [];
  for (const entry of record.songs) {
    const parsed = parseAdminSongEntry(entry);
    if (!parsed) {
      return null;
    }
    songs.push(parsed);
  }
  return {
    mode: record.mode,
    totalCount: record.totalCount,
    totalBytes: record.totalBytes,
    songs,
  };
}

export function parseAdminSongDeleteResult(
  data: unknown,
): { deleted: true; youtubeId: string } | null {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return null;
  }
  const record = data as { deleted?: unknown; youtubeId?: unknown };
  if (record.deleted !== true) {
    return null;
  }
  if (typeof record.youtubeId !== 'string' || !record.youtubeId) {
    return null;
  }
  return { deleted: true, youtubeId: record.youtubeId };
}

// --------------------------------------------------------------------------
// GET /admin/songs
// --------------------------------------------------------------------------

export type AdminSongsLoadResult =
  | { ok: true; list: AdminSongsList }
  | {
      ok: false;
      code:
        | 'unauthorized'
        | 'forbidden'
        | 'outdated'
        | 'unavailable'
        | 'unreachable'
        | 'timeout'
        | 'unexpected';
      message: string;
    };

export async function getAdminSongs(
  client: AdminSongsHttpClient,
): Promise<AdminSongsLoadResult> {
  try {
    const { data } = await client.get<unknown>('/admin/songs', {
      timeout: ADMIN_SONGS_GET_TIMEOUT_MS,
    });
    const list = parseAdminSongsList(data);
    if (!list) {
      return {
        ok: false,
        code: 'unexpected',
        message:
          'The server gave an unexpected response. Make sure it is a Sonic backend and try again.',
      };
    }
    return { ok: true, list };
  } catch (error) {
    const status = responseStatus(error);
    if (status === 401) {
      return {
        ok: false,
        code: 'unauthorized',
        message: 'Your session is no longer valid. Sign in again to continue.',
      };
    }
    if (status === 403) {
      return {
        ok: false,
        code: 'forbidden',
        message:
          'Admin access is required to manage songs. Sign in with an admin account.',
      };
    }
    if (status === 404) {
      return {
        ok: false,
        code: 'outdated',
        message:
          'This backend is too old to manage songs. Ask your server administrator to update it.',
      };
    }
    if (status === 503) {
      return {
        ok: false,
        code: 'unavailable',
        message:
          responseMessage(error) ??
          'Storage is temporarily unavailable. Please try again later.',
      };
    }
    if (status !== null) {
      return {
        ok: false,
        code: 'unexpected',
        message:
          responseMessage(error) ??
          'The server gave an unexpected response. Try again.',
      };
    }
    if (isTimeoutError(error)) {
      return {
        ok: false,
        code: 'timeout',
        message: 'The server took too long to respond. Try again.',
      };
    }
    return {
      ok: false,
      code: 'unreachable',
      message:
        "Couldn't reach the server. Check that the backend is running and try again.",
    };
  }
}

// --------------------------------------------------------------------------
// DELETE /admin/songs/:youtubeId
// --------------------------------------------------------------------------

export type AdminSongsDeleteResult =
  | { ok: true; youtubeId: string }
  | {
      ok: false;
      code:
        | 'rejected'
        | 'unauthorized'
        | 'forbidden'
        | 'outdated'
        | 'conflict'
        | 'rate-limited'
        | 'unavailable'
        | 'unreachable'
        | 'timeout'
        | 'unexpected';
      message: string;
    };

export async function deleteAdminSong(
  client: AdminSongsHttpClient,
  youtubeId: string,
): Promise<AdminSongsDeleteResult> {
  let path: string;
  try {
    path = `/admin/songs/${encodeURIComponent(youtubeId)}`;
  } catch {
    return { ok: false, code: 'rejected', message: 'Invalid song id.' };
  }
  try {
    const { data } = await client.delete<unknown>(path, {
      timeout: ADMIN_SONGS_DELETE_TIMEOUT_MS,
    });
    const parsed = parseAdminSongDeleteResult(data);
    if (!parsed) {
      return {
        ok: false,
        code: 'unexpected',
        message:
          'The server gave an unexpected response. Make sure it is a Sonic backend and try again.',
      };
    }
    return { ok: true, youtubeId: parsed.youtubeId };
  } catch (error) {
    const status = responseStatus(error);
    if (status === 400) {
      return {
        ok: false,
        code: 'rejected',
        message: responseMessage(error) ?? 'Invalid song id.',
      };
    }
    if (status === 401) {
      return {
        ok: false,
        code: 'unauthorized',
        message: 'Your session is no longer valid. Sign in again to continue.',
      };
    }
    if (status === 403) {
      return {
        ok: false,
        code: 'forbidden',
        message:
          'Admin access is required to manage songs. Sign in with an admin account.',
      };
    }
    if (status === 404) {
      return {
        ok: false,
        code: 'outdated',
        message:
          'This backend is too old to manage songs. Ask your server administrator to update it.',
      };
    }
    if (status === 409) {
      return {
        ok: false,
        code: 'conflict',
        message:
          responseMessage(error) ??
          'This song is downloading. Try again shortly.',
      };
    }
    if (status === 429) {
      return {
        ok: false,
        code: 'rate-limited',
        message:
          'Too many deletes. Wait a minute and try again.',
      };
    }
    if (status === 503) {
      return {
        ok: false,
        code: 'unavailable',
        message:
          responseMessage(error) ??
          'Storage is temporarily unavailable. Please try again later.',
      };
    }
    if (status !== null) {
      return {
        ok: false,
        code: 'unexpected',
        message:
          responseMessage(error) ??
          'The server gave an unexpected response. Try again.',
      };
    }
    // Timeout / connection loss: the delete may or may not have landed. The
    // hook treats this as an unknown result (reload + invalidate), never as a
    // failure to resend automatically.
    if (isTimeoutError(error)) {
      return {
        ok: false,
        code: 'timeout',
        message: 'The request timed out, so the result is unknown.',
      };
    }
    return {
      ok: false,
      code: 'unreachable',
      message: 'The connection was lost, so the result is unknown.',
    };
  }
}

// --------------------------------------------------------------------------
// Display helpers (pure, tested)
// --------------------------------------------------------------------------

/** Human file size (1024-based): "0 B", "512 B", "1.5 KB", "2 MB". */
export function formatBytes(sizeBytes: number): string {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = sizeBytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  if (unit === 0) {
    return `${Math.round(value)} B`;
  }
  const rounded = Math.round(value * 10) / 10;
  const text = Number.isInteger(rounded) ? `${rounded}` : `${rounded}`;
  return `${text} ${units[unit]}`;
}

/** "Never played" for null/empty/invalid dates, else "Last played <date>". */
export function formatLastPlayed(lastPlayedAt: string | null): string {
  const time = lastPlayedTime(lastPlayedAt);
  if (time === null) {
    return 'Never played';
  }
  const date = new Date(time);
  const text = date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `Last played ${text}`;
}

/** Title line: the track name, or "Unknown file" when the backend has no row. */
export function adminSongDisplayTitle(song: AdminSongEntry): string {
  return song.title ?? 'Unknown file';
}

/**
 * Subtitle line: artists when known; the youtubeId for an unknown file (so it
 * stays identifiable); "Unknown Artist" for a named song with no artists.
 */
export function adminSongDisplaySubtitle(song: AdminSongEntry): string {
  if (song.artists.length > 0) {
    return song.artists.join(', ');
  }
  if (song.title === null) {
    return song.youtubeId;
  }
  return 'Unknown Artist';
}

// --------------------------------------------------------------------------
// Local search + sort (pure, tested — no request per keystroke)
// --------------------------------------------------------------------------

/** Case-insensitive substring match over title, artists, and youtubeId. */
export function filterAdminSongs(
  songs: AdminSongEntry[],
  query: string,
): AdminSongEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return songs;
  }
  return songs.filter((song) => {
    if (song.youtubeId.toLowerCase().includes(needle)) {
      return true;
    }
    if (song.title !== null && song.title.toLowerCase().includes(needle)) {
      return true;
    }
    return song.artists.some((artist) =>
      artist.toLowerCase().includes(needle),
    );
  });
}

/**
 * Largest: size descending, then youtubeId ascending.
 * Least-recent: never played first, then oldest first; ties break by size
 * descending, then youtubeId ascending. Returns a new array (never mutates).
 */
export function sortAdminSongs(
  songs: AdminSongEntry[],
  sort: AdminSongSort,
): AdminSongEntry[] {
  const copy = [...songs];
  if (sort === 'largest') {
    copy.sort(
      (a, b) =>
        b.sizeBytes - a.sizeBytes || compareYoutubeId(a.youtubeId, b.youtubeId),
    );
    return copy;
  }
  copy.sort((a, b) => {
    const aTime = lastPlayedTime(a.lastPlayedAt);
    const bTime = lastPlayedTime(b.lastPlayedAt);
    if (aTime === null && bTime === null) {
      // Both never played: fall through to the size tie-breaker.
    } else if (aTime === null) {
      return -1;
    } else if (bTime === null) {
      return 1;
    } else if (aTime !== bTime) {
      return aTime - bTime;
    }
    return (
      b.sizeBytes - a.sizeBytes || compareYoutubeId(a.youtubeId, b.youtubeId)
    );
  });
  return copy;
}

function compareYoutubeId(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function lastPlayedTime(lastPlayedAt: string | null): number | null {
  if (lastPlayedAt === null) {
    return null;
  }
  const trimmed = lastPlayedAt.trim();
  if (!trimmed) {
    return null;
  }
  const time = new Date(trimmed).getTime();
  return Number.isNaN(time) ? null : time;
}

// --------------------------------------------------------------------------
// Local list update after a successful DELETE (pure, tested)
// --------------------------------------------------------------------------

/**
 * Remove one song and update the header totals. Unknown ids return the list
 * unchanged (same reference) so callers can skip re-render work.
 */
export function removeAdminSongFromList(
  list: AdminSongsList,
  youtubeId: string,
): AdminSongsList {
  const index = list.songs.findIndex(
    (song) => song.youtubeId === youtubeId,
  );
  if (index === -1) {
    return list;
  }
  const removed = list.songs[index];
  const songs = [
    ...list.songs.slice(0, index),
    ...list.songs.slice(index + 1),
  ];
  return {
    mode: list.mode,
    totalCount: Math.max(0, list.totalCount - 1),
    totalBytes: Math.max(0, list.totalBytes - removed.sizeBytes),
    songs,
  };
}

// --------------------------------------------------------------------------
// Cache invalidation after a delete (pure, tested)
// --------------------------------------------------------------------------

/**
 * Invalidate the caches that may hold a deleted file's stream. The collection
 * query caches for 1 hour, so it must be dropped explicitly — but this is a
 * narrow invalidation, never queryClient.clear(), and playback keeps running
 * (no stop, no queue clear, no storage-switch reset). The query client is
 * injected (same discipline as the HTTP client) so node:test can observe it.
 */
export function invalidateAdminSongCaches(queryClient: {
  invalidateQueries: (args: { queryKey: string[] }) => void;
}): void {
  queryClient.invalidateQueries({ queryKey: ['collection'] });
  queryClient.invalidateQueries({ queryKey: ['playlistSongs'] });
}

// --------------------------------------------------------------------------
// Error-shape helpers (axios-compatible, no axios import)
// --------------------------------------------------------------------------

function responseStatus(error: unknown): number | null {
  if (error !== null && typeof error === 'object' && 'response' in error) {
    const response = (error as { response?: { status?: unknown } }).response;
    if (response !== null && typeof response === 'object') {
      const status = (response as { status?: unknown }).status;
      if (typeof status === 'number') {
        return status;
      }
    }
  }
  return null;
}

function responseMessage(error: unknown): string | null {
  if (error !== null && typeof error === 'object' && 'response' in error) {
    const response = (error as { response?: { data?: unknown } }).response;
    if (response !== null && typeof response === 'object') {
      const data = (response as { data?: unknown }).data;
      if (data !== null && typeof data === 'object') {
        const message = (data as { message?: unknown }).message;
        if (typeof message === 'string' && message) {
          return message;
        }
        if (
          Array.isArray(message) &&
          message.length > 0 &&
          typeof message[0] === 'string'
        ) {
          return message[0];
        }
      }
    }
  }
  return null;
}

function isTimeoutError(error: unknown): boolean {
  if (error === null || typeof error !== 'object') {
    return false;
  }
  const record = error as { code?: unknown; message?: unknown };
  if (record.code === 'ECONNABORTED') {
    return true;
  }
  return (
    typeof record.message === 'string' && /timeout/i.test(record.message)
  );
}
