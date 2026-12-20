// --------------------------------------------------------------------------
// Pure queue-drawer helpers (zero imports).
//
// Single source of truth for five drawer behaviours: finding a tapped row
// in the live native queue by song identity (not list position), stable row
// keys across queue shifts, display-identity retention across refetches,
// list-vs-skeleton readiness, and the quiet "Adding more songs…" footer.
// This module stays dependency-free so the node:test suite next to it
// executes the EXACT predicates the drawer runs.
// --------------------------------------------------------------------------

/** Minimal shape the helpers need — RNTP `MediaItem` + `PlaybackTrack` satisfy it. */
export interface DrawerQueueItem {
  mediaId?: string | null;
  song?: { id?: string | null } | null;
  title?: string | null;
  artworkUrl?: unknown;
}

/**
 * Stable song identity for keys and live-queue lookup: the native mediaId,
 * falling back to the attached song id, then the title. Never a list index,
 * so keys survive queue shifts.
 */
export function getDrawerItemId(item: DrawerQueueItem): string {
  return item.mediaId ?? item.song?.id ?? item.title ?? "";
}

/**
 * 1-based occurrence of `items[index]`'s id within `items[0..index]`: the
 * first A is 1, the second A is 2. Returns 0 for an out-of-range index.
 */
export function getOccurrenceInList(
  items: readonly DrawerQueueItem[],
  index: number,
): number {
  if (index < 0 || index >= items.length) return 0;
  const id = getDrawerItemId(items[index]);
  let count = 0;
  for (let i = 0; i <= index; i++) {
    if (getDrawerItemId(items[i]) === id) count++;
  }
  return count;
}

/**
 * Stable row key: song identity plus its occurrence number. Two rows for the
 * same song differ by occurrence; shifts that keep the order keep the keys.
 */
export function buildRowKey(id: string, occurrence: number): string {
  return `${id}::${occurrence}`;
}

/**
 * Key for `upcoming[index]`, where `upcoming` is the drawer's rendered
 * upcoming list (everything after the active item). Occurrence is counted
 * within that list, so head shifts that drop the first row keep the rest.
 */
export function getUpcomingRowKey(
  upcoming: readonly DrawerQueueItem[],
  index: number,
): string {
  if (index < 0 || index >= upcoming.length) return `::${index}`;
  return buildRowKey(
    getDrawerItemId(upcoming[index]),
    getOccurrenceInList(upcoming, index),
  );
}

/**
 * Live index of the row's song strictly AFTER the active item: the
 * `occurrence`-th (1-based) match of `mediaId` at indices above
 * `activeIndex`. A null/undefined active index searches from the head.
 * Returns -1 when the song (or that occurrence) is gone — the caller does
 * nothing and refreshes instead of acting on a stale position.
 */
export function findRowIndexAfterActive(
  queue: readonly DrawerQueueItem[],
  activeIndex: number | null | undefined,
  mediaId: string,
  occurrence: number,
): number {
  if (occurrence < 1) return -1;
  const start = (activeIndex ?? -1) + 1;
  let seen = 0;
  for (let i = start; i < queue.length; i++) {
    if (getDrawerItemId(queue[i]) === mediaId) {
      seen++;
      if (seen === occurrence) return i;
    }
  }
  return -1;
}

/**
 * One rendered upcoming row, built in a single pass: stable key, song
 * identity + occurrence for the live-queue tap/remove lookup, the section
 * label (if this row heads a section), and the track itself for display.
 * Occurrence counting matches getOccurrenceInList exactly (see tests), so
 * this replaces the per-row O(n) scan with one O(n) pass.
 */
export interface UpcomingRowModel<T extends DrawerQueueItem = DrawerQueueItem> {
  key: string;
  mediaId: string;
  occurrence: number;
  sectionLabel: string | null;
  item: T;
}

/** Drawer header flags + leading-manual count the section labels derive from. */
export interface RowModelFlags {
  showManualHeader: boolean;
  showRadioHeader: boolean;
  showUpNextHeader: boolean;
  manualCount: number;
}

export function buildUpcomingRowModels<T extends DrawerQueueItem>(
  upcoming: readonly T[],
  flags: RowModelFlags,
): UpcomingRowModel<T>[] {
  const {
    showManualHeader,
    showRadioHeader,
    showUpNextHeader,
    manualCount,
  } = flags;
  const seen = new Map<string, number>();
  const models: UpcomingRowModel<T>[] = new Array(upcoming.length);
  for (let i = 0; i < upcoming.length; i++) {
    const item = upcoming[i];
    const mediaId = getDrawerItemId(item);
    const occurrence = (seen.get(mediaId) ?? 0) + 1;
    seen.set(mediaId, occurrence);
    let sectionLabel: string | null = null;
    if (i === 0) {
      if (showManualHeader) sectionLabel = "NEXT IN QUEUE";
      else if (showRadioHeader) sectionLabel = "NEXT FROM RADIO";
      else if (showUpNextHeader) sectionLabel = "UP NEXT";
    } else if (i === manualCount && showRadioHeader && manualCount > 0) {
      sectionLabel = "NEXT FROM RADIO";
    }
    models[i] = {
      key: buildRowKey(mediaId, occurrence),
      mediaId,
      occurrence,
      sectionLabel,
      item,
    };
  }
  return models;
}

/**
 * Display identity of an artwork value: type + uri. Native artwork can be a
 * URL string, a numeric bundled asset, or a `{ uri, headers }` object;
 * headers never affect pixels, so they are ignored and rows survive native
 * refetches that rebuild the same values in new objects.
 */
export function getDrawerArtworkKey(
  artwork: unknown,
): string | number | undefined {
  if (typeof artwork === "string" || typeof artwork === "number") {
    return artwork;
  }
  if (artwork && typeof artwork === "object" && "uri" in artwork) {
    const uri = (artwork as { uri?: unknown }).uri;
    if (typeof uri === "string" || typeof uri === "number") return uri;
  }
  return undefined;
}

/**
 * True when the drawer should mount the real list instead of the skeleton:
 * the animation gate has passed AND data is ready — either the first fetch
 * settled (even to an empty queue, which then correctly shows the empty
 * state) or the seed already holds rows. `queueLength` is the live queue,
 * which is exactly the seed until the first fetch adopts: so a seeded open
 * shows rows at the gate, while a true cold start holds the skeleton until
 * the fetch lands instead of flashing a blank list.
 */
export function shouldShowQueueList(
  listGate: boolean,
  hasFetched: boolean,
  queueLength: number,
): boolean {
  return listGate && (hasFetched || queueLength > 0);
}

/**
 * True when both queues carry the same song-identity sequence AND the same
 * per-row artwork: the drawer keeps its previous array. A correction that
 * replaces queued copies without changing media IDs (youtubeId-derived
 * artwork changes) yields false, so the refreshed objects — and their new
 * thumbnails — are adopted instead of discarded.
 */
export function hasSameQueueDisplaySequence(
  a: readonly DrawerQueueItem[],
  b: readonly DrawerQueueItem[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (getDrawerItemId(a[i]) !== getDrawerItemId(b[i])) return false;
    if (
      getDrawerArtworkKey(a[i].artworkUrl) !==
      getDrawerArtworkKey(b[i].artworkUrl)
    ) {
      return false;
    }
  }
  return true;
}

/** Minimal shape the footer predicate needs — `SmartQueueTrack` satisfies it. */
export interface SmartTrackStatus {
  status: string;
}

/**
 * Quiet "Adding more songs…" footer: radio mode while fewer than 7 songs are
 * upcoming and the smart queue still holds a non-failed track; list mode
 * only while an entry is actually resolving or inserting (waiting entries
 * beyond the resolve window are normal, not shimmer-worthy). Pending tracks
 * alone never keep it on — a full upcoming list hides it no matter how many
 * tracks are still resolving. (List entries read ready only once committed,
 * so ready — unlike radio's store-ready — never keeps it on.)
 */
export function shouldShowAddingMore(args: {
  queueType: string;
  upcomingCount: number;
  smartTracks: readonly SmartTrackStatus[];
  listEntries?: readonly SmartTrackStatus[];
}): boolean {
  if (args.upcomingCount >= 7) return false;
  if (args.queueType === "radio") {
    return args.smartTracks.some((track) => track.status !== "failed");
  }
  if (args.queueType === "list") {
    return (args.listEntries ?? []).some(
      (entry) => entry.status === "resolving" || entry.status === "inserting",
    );
  }
  return false;
}
