// --------------------------------------------------------------------------
// Pure stream-URL, playlist-pending, queue-planning + manual media-id helpers
// (zero imports).
//
// Single source of truth for "is this track playable right now": a track is
// playable only with a non-blank stream URL. A Local backend returns playlist
// tracks whose file is missing as `streamUrl: ''` plus a `jobId` marker —
// no job exists for it, so the client starts the download on demand (POST
// /song/play { songId }) before those may enter the native queue. Also plans
// song-tap inserts and stale-tail trims from queue
// snapshots, and owns the manual media-id format (mint + parse in one place,
// so the marker is defined once). This module stays dependency-free so the
// node:test suite next to it executes the EXACT predicates the player runs.
// --------------------------------------------------------------------------

/** Minimal shape the predicates need — Song and PlaylistSong both satisfy it. */
export interface PlaylistStreamEntry {
  streamUrl?: unknown;
  jobId?: unknown;
}

/** True only for a non-blank string URL. Anything else is not playable. */
export function hasUsableStreamUrl(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Trimmed pending marker, or null when the track carries none. A blank or
 * non-string jobId flags nothing for download, so it reads as unplayable.
 */
export function normalizeJobId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * True for a missing-file playlist track: no usable stream URL, but a job-id
 * marker flagging it for on-demand download. Ready tracks (usable URL) and
 * unplayable tracks (no URL and no marker) both read false.
 */
export function isPendingPlaylistTrack(track: PlaylistStreamEntry): boolean {
  return (
    !hasUsableStreamUrl(track.streamUrl) &&
    normalizeJobId(track.jobId) !== null
  );
}

export interface PartitionedPlaylist<T> {
  /** Immediately playable, in playlist order. */
  ready: { track: T; index: number }[];
  /** Missing file with a download to start on demand, in playlist order. */
  pending: { track: T; index: number }[];
  /**
   * No usable URL and no pending marker: skipped always, never enqueued,
   * never resolved.
   */
  unplayable: { track: T; index: number }[];
}

/**
 * Split playlist tracks by playability, keeping each group's playlist order
 * and original index. Every input lands in exactly one group.
 */
export function partitionPlaylistTracks<T extends PlaylistStreamEntry>(
  tracks: readonly T[],
): PartitionedPlaylist<T> {
  const ready: { track: T; index: number }[] = [];
  const pending: { track: T; index: number }[] = [];
  const unplayable: { track: T; index: number }[] = [];
  tracks.forEach((track, index) => {
    if (hasUsableStreamUrl(track.streamUrl)) {
      ready.push({ track, index });
    } else if (normalizeJobId(track.jobId) !== null) {
      pending.push({ track, index });
    } else {
      unplayable.push({ track, index });
    }
  });
  return { ready, pending, unplayable };
}

/**
 * Exact headers attached to every RNTP track: the backend-issued playback
 * token as a Bearer token, verbatim. Never the user's access token — the
 * stream endpoints reject login tokens.
 */
export function buildPlaybackHeaders(
  playbackToken: string,
): Record<string, string> {
  return { Authorization: `Bearer ${playbackToken}` };
}

/**
 * Native insert position for a playlist entry: pending tracks resolve after
 * the initial queue is built, so each one slots in after however many
 * playlist entries before it are already enqueued. Callers clamp to the live
 * native queue length (manual adds/removals shift it).
 */
export function countEnqueuedBefore(
  enqueued: readonly boolean[],
  playlistIndex: number,
): number {
  let count = 0;
  const end = Math.max(0, Math.min(playlistIndex, enqueued.length));
  for (let i = 0; i < end; i++) {
    if (enqueued[i]) count++;
  }
  return count;
}

/**
 * Manual media-id format, defined once: Play Next / Add to Queue copies
 * carry `<songId>::manual-<seq>` so they never share a trackMap entry with
 * another copy of the same song. `formatManualMediaId` mints (callers supply
 * the per-app-start sequence); `songIdFromMediaId` strips back to the song
 * id for song-id comparisons. Ids without the marker pass through untouched.
 */
const MANUAL_MEDIA_ID_MARKER = "::manual-";

export function formatManualMediaId(songId: string, seq: number): string {
  return `${songId}${MANUAL_MEDIA_ID_MARKER}${seq}`;
}

export function songIdFromMediaId(
  mediaId: string | null | undefined,
): string | null {
  if (!mediaId) return null;
  const at = mediaId.lastIndexOf(MANUAL_MEDIA_ID_MARKER);
  if (at === -1) return mediaId;
  return mediaId.slice(0, at);
}

/**
 * True when a live media-id set already holds the song — manual picks match
 * by their song id, so radio never commits a song the user queued manually.
 */
export function queuedMediaIdsIncludeSong(
  queuedMediaIds: ReadonlySet<string | null | undefined>,
  songId: string,
): boolean {
  if (queuedMediaIds.has(songId)) return true;
  for (const mediaId of queuedMediaIds) {
    if (songIdFromMediaId(mediaId) === songId) return true;
  }
  return false;
}

/** Minimal shape the queue planners need — RNTP `MediaItem` satisfies it. */
export interface QueuePlanItem {
  mediaId?: string | null;
}

export type FreshTapTarget =
  /** Empty queue: the tapped track becomes the whole queue. */
  | { action: "set" }
  /** Tapped song is already the active item: resume, touch nothing. */
  | { action: "resume" }
  /** Insert after the active item (`index` is always `< length` here). */
  | { action: "insert"; index: number }
  /** Active item is last (or unknown): append, then skip to it. */
  | { action: "append" };

/**
 * Where a tapped song lands in the live native queue: after the active item
 * so the previous song stays behind it ("Previous" returns to it), never at
 * the active index (which would replay the previous song next). Tapping the
 * active song resumes without touching the queue; a playing manual copy
 * counts (media ids compare by song id).
 */
export function freshTapTarget(
  items: readonly QueuePlanItem[],
  activeIndex: number | null | undefined,
  songId: string,
): FreshTapTarget {
  if (items.length === 0) return { action: "set" };
  const activeMediaId =
    activeIndex === null || activeIndex === undefined
      ? undefined
      : items[activeIndex]?.mediaId;
  // Song-id comparison: a playing manual copy (unique media id) resumes
  // instead of inserting and restarting.
  if (songIdFromMediaId(activeMediaId) === songId) {
    return { action: "resume" };
  }
  const insertIndex =
    activeIndex === null || activeIndex === undefined
      ? items.length
      : activeIndex + 1;
  if (insertIndex >= items.length) return { action: "append" };
  return { action: "insert", index: insertIndex };
}

/**
 * MediaIds of the stale radio tail: every non-manual item after the active
 * song and its contiguous manual block. Manual picks (`isManual`) anywhere
 * later in the queue are excluded, as are the active item, everything before
 * it, and items without a mediaId. Upcoming duplicates of the active song
 * ARE included — the caller removes them from the native queue while keeping
 * the active item and its track-map entry.
 */
export function collectStaleTailMediaIds(
  items: readonly QueuePlanItem[],
  activeIndex: number | null | undefined,
  isManual: (mediaId: string | undefined) => boolean,
): string[] {
  let start = (activeIndex ?? -1) + 1;
  while (start < items.length && isManual(items[start].mediaId ?? undefined)) {
    start++;
  }
  const stale: string[] = [];
  for (let i = start; i < items.length; i++) {
    const mediaId = items[i].mediaId;
    if (mediaId && !isManual(mediaId)) stale.push(mediaId);
  }
  return stale;
}

/**
 * Nearest playable playlist index to `from`, preferring later tracks, or
 * -1 when nothing is playable. Used when the tapped track cannot resolve:
 * playback falls back instead of failing the whole playlist.
 */
export function nearestReadyIndex(
  ready: readonly boolean[],
  from: number,
): number {
  for (let i = Math.max(0, from); i < ready.length; i++) {
    if (ready[i]) return i;
  }
  for (let i = Math.min(from, ready.length - 1); i >= 0; i--) {
    if (ready[i]) return i;
  }
  return -1;
}
