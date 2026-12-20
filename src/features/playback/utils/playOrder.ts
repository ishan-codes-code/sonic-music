// --------------------------------------------------------------------------
// Pure playlist play-order planning (zero imports).
//
// Single source of truth for app-owned playlist shuffle: the app decides the
// order and the native queue is kept in that order, so the queue drawer shows
// what really plays next. Native shuffle (setShuffleEnabled) is never used.
//
// Model: a playlist run owns a play order — the playlist indices in current
// play order (identity when unshuffled). Reorders build the new play order
// over ALL songs — still-downloading tracks follow the same rules as ready
// ones — and derive native moves from the live items only: toggle-on
// shuffles everything ranked after the current song, toggle-off restores the
// original order, taps put the tapped song first and shuffle the rest.
// Slots of removed or unplayable entries ride along harmlessly (they never
// enqueue); drawer taps are the one reorder that preserves every other slot.
// Toggles and taps never re-add a removed song: every plan permutes items
// already in the native queue, applied with moveMediaItem, never touching
// the active item itself (its index may shift as other items move around it
// — that is how the current song survives). Armed-handoff radio commits pin
// after all list songs: toggles and taps route around them, and resolving
// list songs never insert after them (see the radio flag + the insert cap).
//
// moveMediaItem(from, to) lands the moved item at final index `to` on every
// platform (verified: iOS QueueManager remove-then-insert, Android Media3
// "moves to the new index", web QueueManager splice), and non-active moves
// preserve the active item with index tracking. planMoves simulates exactly
// that rule, so the emitted sequence is correct by construction.
//
// This module stays dependency-free so the node:test suite next to it
// executes the EXACT planning the player runs.
// --------------------------------------------------------------------------

/** One reorder step: moveMediaItem(from, to). `to` is the item's final index. */
export interface PlayOrderMove {
  from: number;
  to: number;
}

/**
 * One live native queue item. Manual = a playNext/addToQueue pick (or a
 * playlist song with no playlist slot — e.g. a track appended outside the
 * playlist run — which must stay put with the manuals rather than join a
 * permutation it has no slot in).
 */
export interface PlayOrderItem {
  /** Unique within the queue (the live media id, or a missing-id fallback). */
  key: string;
  manual: boolean;
  /** Playlist position for playlist songs; null for manual items. */
  playlistIndex: number | null;
  /**
   * Armed-handoff radio commit: unmapped and not a user pick. Reads manual
   * (it joins no permutation) but the planners pin it after all list songs
   * instead of with the user manuals, and resolving list songs never insert
   * after it. Absent (undefined) on hand-built items — same as false.
   */
  radio?: boolean;
}

/** A reorder plan: native moves plus the play order mirroring the result. */
export interface PlayOrderPlan {
  moves: PlayOrderMove[];
  /** Playlist indices in the new play order (same slots model as the input). */
  playOrder: number[];
}

/** `rand` returns a float in [0, 1). Production passes Math.random. */
export type PlayOrderRandom = () => number;

/**
 * True for playNext/addToQueue manual picks by trackMap source. The single
 * definition shared by the drawer, the queue classifier, and the planners'
 * callers — playlist and radio tracks (source unset) both read false.
 */
export function isManualSource(source: string | undefined): boolean {
  return source === 'playNext' || source === 'addToQueue';
}

/**
 * Random playlist index for header Play with shuffle on: any song may come
 * first. Returns 0 for an empty playlist (callers never start those).
 */
export function randomStartIndex(
  count: number,
  rand: PlayOrderRandom,
): number {
  if (count <= 0) return 0;
  const picked = Math.floor(rand() * count);
  return Math.max(0, Math.min(picked, count - 1));
}

/** Fisher-Yates shuffle returning a new array; the input is untouched. */
export function shuffleArray<T>(items: readonly T[], rand: PlayOrderRandom): T[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const swap = shuffled[i]!;
    shuffled[i] = shuffled[j]!;
    shuffled[j] = swap;
  }
  return shuffled;
}

/**
 * Initial play order for a playlist start: identity when unshuffled, else the
 * tapped (or randomly picked) start index first and the rest shuffled.
 * `startIndex` is clamped into range; an empty playlist yields [].
 */
export function buildStartOrder(
  total: number,
  startIndex: number,
  shuffle: boolean,
  rand: PlayOrderRandom,
): number[] {
  if (total <= 0) return [];
  const start = Math.max(0, Math.min(startIndex, total - 1));
  if (!shuffle) {
    return Array.from({ length: total }, (_, i) => i);
  }
  const rest: number[] = [];
  for (let i = 0; i < total; i++) {
    if (i !== start) rest.push(i);
  }
  return [start, ...shuffleArray(rest, rand)];
}

/**
 * First playlist index at or after `fromRank` in play order whose `readyAt`
 * flag is true, or -1 when nothing from there on is playable. The shuffled
 * start-track fallback scans from rank 1 (rank 0 just failed).
 */
export function firstReadyInPlayOrder(
  playOrder: readonly number[],
  readyAt: readonly boolean[],
  fromRank = 0,
): number {
  for (let rank = Math.max(0, fromRank); rank < playOrder.length; rank++) {
    const playlistIndex = playOrder[rank]!;
    if (readyAt[playlistIndex]) return playlistIndex;
  }
  return -1;
}

/**
 * Maps each live queue item to its playlist index. Playlist songs are unique
 * (backend unique index), so this is a direct lookup — no occurrence
 * matching. Yields null for items with no playlist slot (unknown ids,
 * including manual picks' unique media ids) — callers treat those as manual.
 */
export function resolvePlaylistIndices(
  liveSongIds: readonly (string | null)[],
  playlistSongIds: readonly string[],
): (number | null)[] {
  const slotBySong = new Map<string, number>();
  for (let i = 0; i < playlistSongIds.length; i++) {
    if (!slotBySong.has(playlistSongIds[i]!)) {
      slotBySong.set(playlistSongIds[i]!, i);
    }
  }
  return liveSongIds.map((songId) =>
    songId === null ? null : (slotBySong.get(songId) ?? null),
  );
}

/**
 * Builds planner items from a live queue snapshot: keys are the live media
 * ids — unique within the queue, since manual picks carry unique ids and
 * playlist songs are unique by backend index — plus the manual rule (flagged
 * manual, or unmapped — see above — which stays put with the manuals).
 * Unmapped items that are NOT user picks are armed-handoff radio commits:
 * they read manual but carry the radio flag, so the planners pin them after
 * all list songs instead of with the user manuals. Items without any id get
 * a positional fallback key: they match nothing across snapshots but never
 * collide within one, and they never read radio. `liveSongIds` and
 * `manualFlags` align with the live queue by index.
 */
export function classifyPlayOrderItems(
  liveSongIds: readonly (string | null)[],
  manualFlags: readonly boolean[],
  playlistSongIds: readonly string[],
): PlayOrderItem[] {
  const resolved = resolvePlaylistIndices(liveSongIds, playlistSongIds);
  return liveSongIds.map((songId, i) => {
    const manual = manualFlags[i] === true || resolved[i] === null;
    return {
      key: songId || `__missing-${i}`,
      manual,
      radio:
        manualFlags[i] !== true &&
        songId !== null &&
        resolved[i] === null,
      playlistIndex: manual ? null : resolved[i],
    };
  });
}

/**
 * One live native queue item for pending-insert planning: the media id as the
 * song id (manual picks carry unique ids, so they never match a playlist
 * slot) plus whether the copy is a manual pick.
 */
export interface PendingInsertLiveItem {
  songId: string | null;
  manual: boolean;
}

/**
 * Native insert position for a resolving pending entry, derived from the LIVE
 * queue. Ranked before the current song in play order: before it, in play
 * order, with no floor — a playlist started at a later song still assembles
 * in order as earlier tracks resolve. Ranked after it: the manual floor
 * first, then the rank boundary from that floor (else the end) — never
 * ahead of the upcoming manual picks. A manual current compares against
 * the last playlist song before it. Removed songs simply are not live.
 * Either way the position caps before the first armed radio commit (see
 * below): a resolving list song plays before radio does. Callers hold the
 * run's insert chain, so each position derives from a queue no other insert
 * is shifting.
 */
export function pendingInsertPosition(args: {
  liveItems: readonly PendingInsertLiveItem[];
  activeIndex: number | null;
  playlistSongIds: readonly string[];
  playOrder: readonly number[];
  playlistIndex: number;
}): number {
  const { liveItems, activeIndex, playlistSongIds, playOrder, playlistIndex } =
    args;
  assertValidPlayOrder(playOrder);
  if (playlistIndex < 0 || playlistIndex >= playOrder.length) {
    throw new Error('[playOrder] pending entry outside the play order');
  }
  const ranks = rankArrayOf(playOrder);
  const entryRank = ranks[playlistIndex]!;
  const resolved = resolvePlaylistIndices(
    liveItems.map((item) => item.songId),
    playlistSongIds,
  );
  const rankOfLive = (i: number): number | null => {
    if (liveItems[i]!.manual) return null;
    const slot = resolved[i];
    if (slot === null || slot === undefined || slot >= ranks.length) {
      return null;
    }
    return ranks[slot]!;
  };
  // Rank boundary at or after `from`: before the first live playlist item
  // ranked after the entry, else at the end.
  const rankBoundaryFrom = (from: number): number => {
    for (let i = from; i < liveItems.length; i++) {
      const rank = rankOfLive(i);
      if (rank !== null && rank > entryRank) return i;
    }
    return liveItems.length;
  };
  // The current song's rank: the active playlist item's rank; a manual
  // current compares against the last playlist song before it; -1 when
  // there is nothing to compare against (nothing playing, an unmapped
  // current, or no playlist song before a manual current).
  let currentRank = -1;
  if (
    activeIndex !== null &&
    activeIndex >= 0 &&
    activeIndex < liveItems.length
  ) {
    if (!liveItems[activeIndex]!.manual) {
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
  // Ranked before the current song: slot by rank with no floor. The scan
  // always matches at or before the active item (or its anchor — both rank
  // above the entry), so the entry lands before the current song, in play
  // order.
  //
  // Ranked after it (or nothing to compare against): the manual floor first
  // — anything manual after the active item is an explicit user choice that
  // must play first — then the rank boundary from that floor, else the end.
  // Searching from the floor (not the head) keeps a played song ranked
  // after the entry from collapsing later landings onto the floor. A null
  // active index treats the whole queue as upcoming.
  const base = activeIndex ?? -1;
  let floor = base + 1;
  for (let i = liveItems.length - 1; i > base; i--) {
    if (liveItems[i]!.manual) {
      floor = i + 1;
      break;
    }
  }
  const uncapped =
    entryRank < currentRank
      ? rankBoundaryFrom(0)
      : Math.max(rankBoundaryFrom(floor), floor);
  // Armed-radio cap: already-committed radio songs sit after all list
  // songs, and a resolving list song plays before radio does — it must
  // never land after them. Unmapped non-manual items are exactly those
  // commits in list/playlist mode; pre-arm queues hold none, so the cap is
  // a no-op there. Missing-id items never cap (they match nothing).
  let cap = liveItems.length;
  for (let i = 0; i < liveItems.length; i++) {
    if (liveItems[i]!.manual || liveItems[i]!.songId === null) continue;
    if (resolved[i] === null || resolved[i] === undefined) {
      cap = i;
      break;
    }
  }
  return Math.min(uncapped, cap);
}

/** True when `playOrder` is a permutation of [0, total). */
export function isPlaylistOrderValid(
  playOrder: readonly number[] | undefined,
  total: number,
): playOrder is number[] {
  if (!playOrder || playOrder.length !== total) return false;
  const seen = new Array<boolean>(total).fill(false);
  for (const playlistIndex of playOrder) {
    if (
      !Number.isInteger(playlistIndex) ||
      playlistIndex < 0 ||
      playlistIndex >= total ||
      seen[playlistIndex]
    ) {
      return false;
    }
    seen[playlistIndex] = true;
  }
  return true;
}

/**
 * Drawer-tap refill: reassigns the play-order slots occupied by live playlist
 * items to their new live order; every other slot (still-downloading,
 * removed, unplayable) keeps its place. Drawer taps are the one reorder that
 * preserves other slots — toggles and tap reshuffles rebuild the order over
 * all songs instead. Throws when the new order is not exactly the live set —
 * a permutation must never silently gain or drop a song.
 */
export function mirrorPlayOrder(
  playOrder: readonly number[],
  livePlaylistIndicesInNewOrder: readonly number[],
): number[] {
  const liveSet = new Set(livePlaylistIndicesInNewOrder);
  if (liveSet.size !== livePlaylistIndicesInNewOrder.length) {
    throw new Error('[playOrder] duplicate playlist index in new live order');
  }
  const slots: number[] = [];
  for (let rank = 0; rank < playOrder.length; rank++) {
    if (liveSet.has(playOrder[rank]!)) slots.push(rank);
  }
  if (slots.length !== livePlaylistIndicesInNewOrder.length) {
    throw new Error('[playOrder] new live order does not match live slots');
  }
  slots.sort((a, b) => a - b);
  const next = [...playOrder];
  for (let i = 0; i < slots.length; i++) {
    next[slots[i]!] = livePlaylistIndicesInNewOrder[i]!;
  }
  return next;
}

/**
 * Move sequence turning `liveKeys` into `desiredKeys` — the same multiset in
 * a new order — without ever selecting the active item. Simulates the native
 * index-tracking rule on every step (removal before the active item shifts it
 * down, insertion at or before it shifts it up), so the active item's tracked
 * index is exact and the emitted moves are correct by construction.
 *
 * Throws on caller bugs (length/multiset mismatch, duplicate keys, unknown
 * active item) rather than emitting a wrong order.
 */
export function planMoves(
  liveKeys: readonly string[],
  activeIndex: number,
  desiredKeys: readonly string[],
): PlayOrderMove[] {
  if (liveKeys.length !== desiredKeys.length) {
    throw new Error('[playOrder] live and desired orders differ in length');
  }
  if (activeIndex < 0 || activeIndex >= liveKeys.length) {
    throw new Error('[playOrder] active index out of range');
  }
  if (new Set(desiredKeys).size !== desiredKeys.length) {
    throw new Error('[playOrder] duplicate key in desired order');
  }
  const sortedLive = [...liveKeys].sort();
  const sortedDesired = [...desiredKeys].sort();
  for (let i = 0; i < sortedLive.length; i++) {
    if (sortedLive[i] !== sortedDesired[i]) {
      throw new Error('[playOrder] desired order is not a permutation');
    }
  }

  const moves: PlayOrderMove[] = [];
  const simulated = [...liveKeys];
  let simulatedActive = activeIndex;
  // Quadratic guard: each left-to-right pass provably converges (see below),
  // so exceeding n^2 steps means a bug, not a big queue.
  let steps = 0;
  const maxSteps = liveKeys.length * liveKeys.length + 1;

  for (let t = 0; t < simulated.length; t++) {
    while (simulated[t] !== desiredKeys[t]) {
      if (++steps > maxSteps) {
        throw new Error('[playOrder] move planning did not converge');
      }
      let from: number;
      let to: number;
      if (desiredKeys[t] === simulated[simulatedActive]) {
        // The active item belongs here, left of where it stands: it cannot
        // move itself, so the item in the way moves to just after it (a
        // forward move — safe on every platform, like all our moves) and the
        // active index shifts one step closer. Repeats until it arrives.
        from = t;
        to = simulatedActive;
      } else {
        // Positions before t are final and keys are unique, so the wanted
        // item stands at or after t — a backward move (never the active item:
        // that case is the branch above).
        const s = simulated.indexOf(desiredKeys[t]!, t);
        if (s === -1 || s === simulatedActive) {
          throw new Error('[playOrder] cannot place without moving active');
        }
        from = s;
        to = t;
      }
      moves.push({ from, to });
      const [moved] = simulated.splice(from, 1);
      simulated.splice(to, 0, moved!);
      // Native index tracking, mirrored exactly (iOS QueueManager, Media3,
      // web QueueManager all agree): removal before the active item shifts it
      // down, insertion at or before it shifts it up.
      if (from < simulatedActive) simulatedActive--;
      if (to <= simulatedActive) simulatedActive++;
    }
  }
  return moves;
}

function assertValidPlayOrder(playOrder: readonly number[]): void {
  if (!isPlaylistOrderValid(playOrder, playOrder.length)) {
    throw new Error('[playOrder] play order is not a permutation');
  }
}

/** Rank array: ranks[playlistIndex] = its rank in the given order. */
function rankArrayOf(playOrder: readonly number[]): number[] {
  const ranks: number[] = new Array(playOrder.length);
  playOrder.forEach((playlistIndex, rank) => {
    ranks[playlistIndex] = rank;
  });
  return ranks;
}

function requiredPlaylistIndex(item: PlayOrderItem): number {
  if (item.manual || item.playlistIndex === null) {
    throw new Error('[playOrder] expected a playlist item with a slot');
  }
  return item.playlistIndex;
}

function planMovesForDesired(
  items: readonly PlayOrderItem[],
  activeIndex: number,
  desired: readonly PlayOrderItem[],
): PlayOrderMove[] {
  return planMoves(
    items.map((item) => item.key),
    activeIndex,
    desired.map((item) => item.key),
  );
}

/**
 * Toggle-on plan: everything up to and including the current song stays; the
 * upcoming manual picks stay first in their order; everything ranked after
 * the current song — live, pending, or vacant — is shuffled, and the live
 * upcoming playlist songs take that shuffled order. Armed radio commits pin
 * after all list songs (never with the user manuals). Emits no move at or
 * before the active index. When the current song is manual (it has no rank),
 * the pinned prefix is whatever the played live playlist songs rank within.
 */
export function planToggleOn(args: {
  items: readonly PlayOrderItem[];
  activeIndex: number;
  playOrder: readonly number[];
  rand: PlayOrderRandom;
}): PlayOrderPlan {
  const { items, activeIndex, playOrder, rand } = args;
  if (activeIndex < 0 || activeIndex >= items.length) {
    throw new Error('[playOrder] active index out of range');
  }
  assertValidPlayOrder(playOrder);
  const ranks = rankArrayOf(playOrder);
  let pinnedThrough = -1;
  for (let i = 0; i <= activeIndex; i++) {
    const item = items[i];
    if (!item.manual && item.playlistIndex !== null) {
      pinnedThrough = Math.max(pinnedThrough, ranks[item.playlistIndex]);
    }
  }
  const nextOrder = [
    ...playOrder.slice(0, pinnedThrough + 1),
    ...shuffleArray(playOrder.slice(pinnedThrough + 1), rand),
  ];
  const nextRanks = rankArrayOf(nextOrder);
  const upcoming = items.slice(activeIndex + 1);
  const upcomingPlaylist = upcoming
    .filter((item) => !item.manual)
    .sort(
      (a, b) =>
        nextRanks[requiredPlaylistIndex(a)] -
        nextRanks[requiredPlaylistIndex(b)],
    );
  const desired = [
    ...items.slice(0, activeIndex + 1),
    ...upcoming.filter((item) => item.manual && item.radio !== true),
    ...upcomingPlaylist,
    ...upcoming.filter((item) => item.radio === true),
  ];
  return {
    moves: planMovesForDesired(items, activeIndex, desired),
    playOrder: nextOrder,
  };
}

/**
 * Toggle-off plan: the play order is the original order, pending included;
 * the live playlist songs return to it around the anchor — the current song
 * when it is a playlist song, else the last playlist song before it (all
 * playlist songs go after when there is none). Earlier ones land before the
 * current song (after any played manuals, so Previous walks the playlist in
 * order), later ones after it; upcoming manuals stay first in their order.
 * Armed radio commits pin after all list songs (a user-dragged radio copy
 * normalizes back to the tail). The current song itself is never moved.
 */
export function planToggleOff(args: {
  items: readonly PlayOrderItem[];
  activeIndex: number;
  playOrder: readonly number[];
}): PlayOrderPlan {
  const { items, activeIndex, playOrder } = args;
  if (activeIndex < 0 || activeIndex >= items.length) {
    throw new Error('[playOrder] active index out of range');
  }
  assertValidPlayOrder(playOrder);
  const active = items[activeIndex];
  let anchor: number | null = null;
  if (!active.manual) {
    if (active.playlistIndex === null) {
      throw new Error('[playOrder] playlist item without a playlist index');
    }
    anchor = active.playlistIndex;
  } else {
    for (let i = activeIndex - 1; i >= 0; i--) {
      const candidate = items[i]!;
      if (!candidate.manual && candidate.playlistIndex !== null) {
        anchor = candidate.playlistIndex;
        break;
      }
    }
  }
  const earlier: PlayOrderItem[] = [];
  const later: PlayOrderItem[] = [];
  for (let i = 0; i < items.length; i++) {
    if (i === activeIndex) continue;
    const item = items[i]!;
    if (item.manual || item.playlistIndex === null) continue;
    if (anchor === null || item.playlistIndex > anchor) later.push(item);
    else earlier.push(item);
  }
  earlier.sort(
    (a, b) => requiredPlaylistIndex(a) - requiredPlaylistIndex(b),
  );
  later.sort((a, b) => requiredPlaylistIndex(a) - requiredPlaylistIndex(b));
  const desired = [
    ...items
      .slice(0, activeIndex)
      .filter((item) => item.manual && item.radio !== true),
    ...earlier,
    active,
    ...items
      .slice(activeIndex + 1)
      .filter((item) => item.manual && item.radio !== true),
    ...later,
    ...items.filter((item, i) => i !== activeIndex && item.radio === true),
  ];
  return {
    moves: planMovesForDesired(items, activeIndex, desired),
    playOrder: Array.from({ length: playOrder.length }, (_, i) => i),
  };
}

/**
 * Playlist-tap plan with shuffle on, applied AFTER skipping to the tapped
 * song (`activeIndex` is the post-skip index): the tapped song plays first
 * and every other song — played, upcoming, or still downloading — is
 * shuffled after it; upcoming manuals stay right after it in their order;
 * played manuals stay at the head; armed radio commits pin after all list
 * songs.
 */
export function planTapReshuffle(args: {
  items: readonly PlayOrderItem[];
  activeIndex: number;
  playOrder: readonly number[];
  rand: PlayOrderRandom;
}): PlayOrderPlan {
  const { items, activeIndex, playOrder, rand } = args;
  if (activeIndex < 0 || activeIndex >= items.length) {
    throw new Error('[playOrder] active index out of range');
  }
  assertValidPlayOrder(playOrder);
  const active = items[activeIndex];
  // Taps always land on a playlist song (callers skip to its playlist copy
  // first); a manual active item is a caller bug, loud here.
  const tapped = requiredPlaylistIndex(active);
  const nextOrder = [
    tapped,
    ...shuffleArray(
      playOrder.filter((playlistIndex) => playlistIndex !== tapped),
      rand,
    ),
  ];
  const nextRanks = rankArrayOf(nextOrder);
  const others = items
    .filter((item, i) => i !== activeIndex && !item.manual)
    .sort(
      (a, b) =>
        nextRanks[requiredPlaylistIndex(a)] -
        nextRanks[requiredPlaylistIndex(b)],
    );
  const desired = [
    ...items
      .slice(0, activeIndex)
      .filter((item) => item.manual && item.radio !== true),
    active,
    ...items
      .slice(activeIndex + 1)
      .filter((item) => item.manual && item.radio !== true),
    ...others,
    ...items.filter((item) => item.radio === true),
  ];
  return {
    moves: planMovesForDesired(items, activeIndex, desired),
    playOrder: nextOrder,
  };
}
