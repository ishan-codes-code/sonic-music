// --------------------------------------------------------------------------
// Pure list-queue helpers (zero runtime imports).
//
// Single source of truth for list-mode (albums, remote collections, mixes)
// playback decisions: resolving a list row into a `/song/play` payload,
// and planning a list tap from a live queue snapshot. Ordering itself reuses
// playOrder.ts (start/toggle/tap plans, insert positions, background picks)
// — this module only covers what lists add: metadata identity (rows carry
// no stream URL) and run-coverage taps ("from that song onwards").
//
// Mix rows resolve by songId/youtubeId/trackKey only — never externalId.
// Remote rows fall back to their iTunes id as externalId, like search rows.
// This module stays dependency-free (one erased type import) so the
// node:test suite next to it executes the EXACT decisions the player runs.
// --------------------------------------------------------------------------

import type { PlaySongDto } from "../types";

/** Minimal row shape the helpers need — `CollectionTrack` satisfies it. */
export interface ListQueueTrack {
  title: string;
  artist: string;
  album?: string;
  artwork?: string;
  /** Raw duration string (seconds). Empty string if unknown. */
  duration: string;
  songId?: string;
  youtubeId?: string;
  externalId?: string;
  trackKey?: string;
}

/**
 * `/song/play` payload for a list row, or null when the row carries no
 * usable identity (unplayable: skipped always, never resolved, never tapped
 * into). Priority is server id first, then YouTube id, then track key;
 * remote rows fall back to their iTunes id as externalId. Mix callers pass
 * `allowExternalId: false` so a mix row can never resolve as external —
 * mix rows always carry one of the first three (the mix mapper drops rows
 * without any), so the flag only bites on malformed input.
 */
export function buildListTrackPayload(
  track: ListQueueTrack,
  opts?: { allowExternalId?: boolean },
): PlaySongDto | null {
  if (track.songId) return { songId: track.songId };
  const allowExternalId = opts?.allowExternalId ?? true;
  const identity =
    track.youtubeId ||
    track.trackKey ||
    (allowExternalId ? track.externalId : undefined);
  if (!identity) return null;
  const seconds = Number(track.duration);
  const base = {
    trackName: track.title,
    artistName: track.artist,
    image: track.artwork,
    duration:
      Number.isFinite(seconds) && seconds > 0 ? seconds : undefined,
    albumName: track.album ?? undefined,
  };
  if (track.youtubeId) return { ...base, youtubeId: track.youtubeId };
  if (track.trackKey) return { ...base, trackKey: track.trackKey };
  return { ...base, externalId: identity };
}

export type ListTapAction =
  /** No joinable run covers the tap: start the list from the tapped song. */
  | { action: "rebuild" }
  /** The tapped song's resolved copy is live: skip to it by identity. */
  | { action: "skip-live"; songId: string }
  /** Join (or start) the entry pipeline, then skip to the inserted copy. */
  | { action: "resolve-then-skip"; listIndex: number }
  /** The row carries no playable identity: toast, touch nothing. */
  | { action: "unplayable" };

/** Entry states the tap planner reads — the store's status or "no entry". */
export type ListTapEntryStatus =
  | "waiting"
  | "resolving"
  | "inserting"
  | "ready"
  | "failed"
  | null;

/**
 * Where a list tap goes. `runCovers` is false when no joinable run for this
 * list exists, when the run belongs to another list, or when the tapped
 * index lies outside the run's covered range (lists play from the tapped
 * song onwards, so earlier songs are not in the run). A ready entry whose
 * resolved song left the live queue (manual removal) rebuilds from the tap;
 * any other non-ready entry resolves first, then skips.
 */
export function planListTap(args: {
  runCovers: boolean;
  resolvable: boolean;
  entryStatus: ListTapEntryStatus;
  listIndex: number;
  liveSongIds: readonly (string | null)[];
  songId: string | null;
}): ListTapAction {
  const { runCovers, resolvable, entryStatus, listIndex, liveSongIds, songId } =
    args;
  if (!runCovers) return { action: "rebuild" };
  if (!resolvable) return { action: "unplayable" };
  if (entryStatus === "ready") {
    if (songId !== null && liveSongIds.includes(songId)) {
      return { action: "skip-live", songId };
    }
    return { action: "rebuild" };
  }
  if (entryStatus === null) return { action: "rebuild" };
  return { action: "resolve-then-skip", listIndex };
}

/**
 * Unplayed list songs kept resolved or resolving ahead of the current song,
 * in play order. Only this window resolves eagerly; the rest stay waiting
 * until playback advances (or a toggle/tap/removal re-aims the window).
 */
export const LIST_RESOLVE_WINDOW = 3;

/**
 * Unplayed playlist songs kept resolved or resolving ahead of the current
 * song, in play order. Playlists resolve through the same window planner as
 * lists (missing entries read as ready-at-load rows: live ones hold a slot,
 * removed ones slide past); only the width differs.
 */
export const PLAYLIST_RESOLVE_WINDOW = 5;

/**
 * Waiting entries to start resolving now so the next `windowSize` unplayed
 * list songs in play order are resolved or resolving. Ranked after the
 * current song only (a manual current anchors on the last list song before
 * it, mirroring countRemainingListSongs): ready-and-live, resolving, and
 * inserting entries occupy window slots; failed entries never do (they retry
 * on tap); ready-but-removed entries occupy none (the user removed them —
 * the window must slide past, or removing every upcoming song would strand
 * playback); entries before the current rank and uncovered/unplayable rows
 * (no entry) are ignored. Returns picks in play order.
 */
export function planListResolveWindow(args: {
  liveSongIds: readonly (string | null)[];
  manualFlags: readonly boolean[];
  activeIndex: number | null;
  listSongIds: readonly string[];
  playOrder: readonly number[];
  entries: readonly { listIndex: number; status: ListTapEntryStatus }[];
  windowSize?: number;
}): number[] {
  const {
    liveSongIds,
    manualFlags,
    activeIndex,
    listSongIds,
    playOrder,
    entries,
  } = args;
  const windowSize = args.windowSize ?? LIST_RESOLVE_WINDOW;
  if (windowSize <= 0) return [];
  const ranks: number[] = new Array(playOrder.length);
  playOrder.forEach((listIndex, rank) => {
    ranks[listIndex] = rank;
  });
  const slotBySongId = new Map<string, number>();
  listSongIds.forEach((songId, listIndex) => {
    if (songId && !slotBySongId.has(songId)) {
      slotBySongId.set(songId, listIndex);
    }
  });
  const liveSlots = new Set<number>();
  const rankOfLive = (i: number): number | null => {
    if (manualFlags[i] === true) return null;
    const slot = slotBySongId.get(liveSongIds[i] ?? "");
    if (slot === undefined) return null;
    liveSlots.add(slot);
    return ranks[slot] ?? null;
  };
  let currentRank = -1;
  if (
    activeIndex !== null &&
    activeIndex >= 0 &&
    activeIndex < liveSongIds.length
  ) {
    if (manualFlags[activeIndex] !== true) {
      currentRank = rankOfLive(activeIndex) ?? -1;
    } else {
      for (let i = activeIndex - 1; i >= 0; i--) {
        const rank = rankOfLive(i);
        if (rank !== null) {
          currentRank = rank;
          break;
        }
      }
    }
  }
  // rankOfLive was only called for the anchor search above; collect every
  // live slot so ready-and-live reads true regardless of position.
  for (let i = 0; i < liveSongIds.length; i++) rankOfLive(i);
  const statusByIndex = new Map<number, ListTapEntryStatus>();
  for (const entry of entries) statusByIndex.set(entry.listIndex, entry.status);
  const picks: number[] = [];
  let occupied = 0;
  for (let rank = currentRank + 1; rank < playOrder.length && occupied < windowSize; rank++) {
    const listIndex = playOrder[rank]!;
    const status = statusByIndex.get(listIndex);
    if (status === undefined || status === null) continue;
    if (status === "failed") continue;
    if (status === "ready") {
      if (liveSlots.has(listIndex)) occupied++;
      continue;
    }
    occupied++;
    if (status === "waiting") picks.push(listIndex);
  }
  return picks;
}

// --------------------------------------------------------------------------
// Continue-into-radio handoff (pure decisions).
//
// When a list (playlist, album, mix — shuffled or not) is nearly finished,
// radio arms: recommendations seeded from its last song in play order are
// fetched early enough that the first radio commit lands before the list
// ends. Once the last list song is current, the queue flips to radio and
// behaves as radio does from then on. Radio must never repeat songs from
// the list or the queue: recommendations carry no song id, so exclusions
// compare on trackKey/youtubeId.
// --------------------------------------------------------------------------

/**
 * Unplayed list songs remaining at which radio arms: with this many left
 * (each minutes of audio), the fetch + enrich + first resolve lands before
 * the list ends.
 */
export const RADIO_HANDOFF_ARM_REMAINING = 2;

/** True when the list is nearly finished and radio should arm. */
export function shouldArmRadioHandoff(remainingUnplayed: number): boolean {
  return remainingUnplayed <= RADIO_HANDOFF_ARM_REMAINING;
}

/** True when nothing list-owned plays after the current song: flip to radio. */
export function shouldFlipToRadio(remainingUnplayed: number): boolean {
  return remainingUnplayed <= 0;
}

/** What kind of song is current, as far as the handoff cares. */
export type HandoffCurrentKind =
  /** A list/playlist song (mapped to a run slot, not a manual pick). */
  | "list"
  /** A playNext/addToQueue pick (flagged manual; wins over the slot map). */
  | "manual"
  /** An armed-radio commit (unmapped, not a user pick). */
  | "radio"
  /** Nothing playing, out of range, or the current item has no id. */
  | "none";

/**
 * Classify the current item for the repeat rule: a flagged manual pick is
 * manual even when its song also sits in the list; an unmapped non-manual
 * item with an id is a radio commit; a mapped one is a list song.
 */
export function classifyHandoffCurrent(args: {
  liveSongIds: readonly (string | null)[];
  manualFlags: readonly boolean[];
  activeIndex: number | null;
  listSongIds: readonly string[];
}): HandoffCurrentKind {
  const { liveSongIds, manualFlags, activeIndex, listSongIds } = args;
  if (
    activeIndex === null ||
    activeIndex < 0 ||
    activeIndex >= liveSongIds.length
  ) {
    return "none";
  }
  if (manualFlags[activeIndex] === true) return "manual";
  const songId = liveSongIds[activeIndex];
  if (!songId) return "none";
  return listSongIds.includes(songId) ? "list" : "radio";
}

/**
 * Whether an active native repeat mode blocks the flip to radio. Repeat
 * loops the list, so it blocks — except when the current song is already a
 * radio commit: repeat-one on a radio song must still flip (the queue is
 * radio's from that song on; the list behind it is finished). Repeat on a
 * list song or a manual pick blocks exactly as before.
 */
export function handoffRepeatBlocksFlip(args: {
  repeatActive: boolean;
  currentKind: HandoffCurrentKind;
}): boolean {
  return args.repeatActive && args.currentKind !== "radio";
}

/**
 * Unplayed list songs: live upcoming list copies (after the active item —
 * manual picks and unmapped songs such as already-committed radio are not
 * list songs) plus covered-but-unresolved entries ranked after the current
 * song in play order (before-ranked ones insert behind the current song, so
 * they never auto-play and must not hold the flip). The current rank
 * mirrors pendingInsertPosition: a manual current anchors on the last list
 * song before it, and -1 when there is nothing to compare against.
 */
export function countRemainingListSongs(args: {
  liveSongIds: readonly (string | null)[];
  manualFlags: readonly boolean[];
  activeIndex: number | null;
  /** Resolved song id per list index ("" until resolved). */
  listSongIds: readonly string[];
  playOrder: readonly number[];
  /** Covered entry indices still resolving (waiting/resolving/inserting). */
  unresolvedIndices: readonly number[];
}): number {
  const {
    liveSongIds,
    manualFlags,
    activeIndex,
    listSongIds,
    playOrder,
    unresolvedIndices,
  } = args;
  const ranks: number[] = new Array(playOrder.length);
  playOrder.forEach((listIndex, rank) => {
    ranks[listIndex] = rank;
  });
  const slotBySongId = new Map<string, number>();
  listSongIds.forEach((songId, listIndex) => {
    if (songId && !slotBySongId.has(songId)) {
      slotBySongId.set(songId, listIndex);
    }
  });
  const rankOfLive = (i: number): number | null => {
    if (manualFlags[i] === true) return null;
    const slot = slotBySongId.get(liveSongIds[i] ?? "");
    if (slot === undefined) return null;
    return ranks[slot] ?? null;
  };
  let currentRank = -1;
  if (
    activeIndex !== null &&
    activeIndex >= 0 &&
    activeIndex < liveSongIds.length
  ) {
    if (manualFlags[activeIndex] !== true) {
      currentRank = rankOfLive(activeIndex) ?? -1;
    } else {
      for (let i = activeIndex - 1; i >= 0; i--) {
        const rank = rankOfLive(i);
        if (rank !== null) {
          currentRank = rank;
          break;
        }
      }
    }
  }
  const base = activeIndex ?? -1;
  let remaining = 0;
  for (let i = base + 1; i < liveSongIds.length; i++) {
    if (rankOfLive(i) !== null) remaining++;
  }
  for (const listIndex of unresolvedIndices) {
    if ((ranks[listIndex] ?? -1) > currentRank) remaining++;
  }
  return remaining;
}

/**
 * Seed song id for the handoff recommendations: the last song in play
 * order, walking back past unresolved slots (""). Null when nothing in the
 * list resolved yet (no transitions can be firing then — defensive).
 */
export function handoffSeedSongId(
  listSongIds: readonly string[],
  playOrder: readonly number[],
): string | null {
  for (let rank = playOrder.length - 1; rank >= 0; rank--) {
    const songId = listSongIds[playOrder[rank]!];
    if (songId) return songId;
  }
  return null;
}

/**
 * Minimal song/row identity the exclusion matcher needs — `Song` and list
 * rows both satisfy it. `songId` covers rows known only by server id (the
 * matcher checks it when a recommendation carries one).
 */
export interface HandoffSongIdentity {
  songId?: string | null;
  trackKey?: string | null;
  youtubeId?: string | null;
}

/** Minimal recommendation shape the exclusion matcher needs. */
export interface HandoffRecommendation {
  trackKey: string;
  songId?: string | null;
  youtubeId?: string | null;
}

/**
 * Recommendation trackKeys to exclude from the handoff radio: anything
 * matching a known song by trackKey, youtubeId, or (when the recommendation
 * carries one) songId. Callers pass resolved songs (the track map) PLUS
 * every row identity of the list/playlist, resolved or not — an unresolved
 * row's youtubeId/trackKey is known from its metadata before it resolves.
 * Null/blank identities never match.
 */
export function handoffExcludedTrackKeys(args: {
  recs: readonly HandoffRecommendation[];
  knownSongs: readonly HandoffSongIdentity[];
}): string[] {
  const ids = new Set<string>();
  const keys = new Set<string>();
  const tubes = new Set<string>();
  for (const song of args.knownSongs) {
    if (song.songId) ids.add(song.songId);
    if (song.trackKey) keys.add(song.trackKey);
    if (song.youtubeId) tubes.add(song.youtubeId);
  }
  const excluded: string[] = [];
  for (const rec of args.recs) {
    if (
      keys.has(rec.trackKey) ||
      (rec.songId != null && rec.songId !== "" && ids.has(rec.songId)) ||
      (rec.youtubeId != null &&
        rec.youtubeId !== "" &&
        tubes.has(rec.youtubeId))
    ) {
      excluded.push(rec.trackKey);
    }
  }
  return excluded;
}
