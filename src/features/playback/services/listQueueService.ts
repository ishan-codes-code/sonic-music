import TrackPlayer, { RepeatMode } from "@rntp/player";
import { resolveStream } from "../api/playbackApi";
import { usePlaybackStore } from "../store/usePlaybackStore";
import { useJobStore } from "../store/useJobStore";
import { useListQueueStore } from "../store/useListQueueStore";
import type { ListEntryStatus } from "../store/useListQueueStore";
import { useSmartQueueStore } from "../store/useSmartQueueStore";
import { startSmartQueueRadio } from "./smartQueueService";
import {
  getActivePlaylistRun,
  isPlaylistRunCurrent,
  isPlaylistRunJoinable,
  cancelPlaylistResolution,
  resolvePlaylistEntriesInBackground,
  type PlaylistRun,
} from "./playlistPendingService";
import { currentPlayOpId } from "./queueLock";
import { createPlaybackTrack } from "../utils/playbackHelpers";
import {
  isManualSource,
  isPlaylistOrderValid,
  pendingInsertPosition,
} from "../utils/playOrder";
import {
  classifyHandoffCurrent,
  countRemainingListSongs,
  handoffExcludedTrackKeys,
  handoffRepeatBlocksFlip,
  handoffSeedSongId,
  planListResolveWindow,
  shouldArmRadioHandoff,
  shouldFlipToRadio,
  type HandoffSongIdentity,
} from "../utils/listQueue";
import {
  applyQueueReorder,
  syncQueuePlayOrderAfterDrawerMove,
  type QueueReorderRun,
} from "./playlistReorder";
import type { PlayOrderPlan, PlayOrderItem } from "../utils/playOrder";
import {
  isJobPollingCancelled,
  JobPollingCancelledError,
} from "./jobCancellation";
import type {
  PlaybackTrack,
  PlaySongDto,
  Song,
} from "../types";

// --------------------------------------------------------------------------
// List-mode resolve-ahead playback (albums, remote collections, mixes).
//
// A list's rows carry metadata but no stream URL, so each one resolves
// through the SAME single-song pipeline radio uses (`resolveStream`, then
// `createPlaybackTrack`) — but as a list mode that is not radio: no iTunes
// enrichment (row metadata is already there), no re-seed, no tail trim, and
// unplayed list songs are never dropped. The start track resolves first and
// plays immediately; after that only the next LIST_RESOLVE_WINDOW unplayed
// songs in play order resolve eagerly (one serial loop per run, topped up on
// transitions, taps, toggles, drawer reorders/removals, and failures) and
// slot into the native queue at their live-derived play-order positions
// as they complete. List order holds even when a later song resolves first
// (a tap resolving ahead of the background chain): every commit positions
// from the live queue, never from completion order. A failed song is
// skipped — recorded on its entry, retried when tapped.
//
// Module-level run state (not per-hook), mirroring playlistPendingService:
// a playList()/play()/playPlaylist()/stop() from ANY component — or a
// server switch — invalidates in-flight resolutions before they can touch a
// replaced queue. Entry lifecycle: waiting → resolving → inserting → ready,
// with failed for terminal failures. Statuses live in useListQueueStore (so
// skip availability and the drawer footer stay reactive); pipeline
// ownership lives on the run (taps join in-flight work — one resolve, one
// insertion per entry).
//
// Shuffle reuses the playOrder.ts planners through the shared reorder core
// (applyQueueReorder): queued songs move, waiting songs follow the
// republished play order, the current song is never touched.
// --------------------------------------------------------------------------

export interface ListRun {
  runId: number;
  listId: string;
  /** Covered range is [startIndex, total): lists play from the tap onwards. */
  startIndex: number;
  total: number;
  /** `/song/play` payload per list index (length total; null = unplayable). */
  payloads: (PlaySongDto | null)[];
  /** Resolved song id per list index ("" until resolved) for live→slot mapping. */
  songIds: string[];
  /** List indices in current play order (length total; identity when unshuffled). */
  playOrder: number[];
  /**
   * True once the initial queue has settled (loaded, or definitively
   * unloadable with background work kicked off). Taps join entry pipelines
   * only on joinable runs; anything earlier rebuilds the list instead of
   * inserting into a queue that is about to be replaced.
   */
  joinable: boolean;
  /**
   * Tail of the per-run insertion chain (same handoff as the playlist runs):
   * each insert phase awaits the previous one, so positions always derive
   * from a live snapshot no other insert is shifting.
   */
  insertChain: Promise<void>;
  /**
   * Owned resolve→insert pipelines by list index. Claimed synchronously:
   * joiners await them instead of starting their own. Cleared on terminal
   * failure so a retry starts fresh; kept once fulfilled so late joiners
   * reuse the track.
   */
  pipelines: Map<number, Promise<PlaybackTrack>>;
  /** True while this run's single background resolve loop is running. */
  resolveLoopActive: boolean;
  /**
   * Every row's identity (songId/youtubeId/trackKey), resolved or not — the
   * handoff exclusions read this so radio can never repeat a list song that
   * has not resolved (or never will).
   */
  rowIdentities: HandoffSongIdentity[];
}

let listRunId = 0;
let activeListRun: ListRun | null = null;

/**
 * Start tracking a list load, superseding any previous run. The run starts
 * non-joinable: taps rebuild until markListRunJoinable publishes the
 * settled queue.
 */
export function startListRun(
  listId: string,
  total: number,
  startIndex: number,
  payloads: readonly (PlaySongDto | null)[],
  playOrder: readonly number[],
  rowIdentities?: readonly HandoffSongIdentity[],
): ListRun {
  const run: ListRun = {
    runId: ++listRunId,
    listId,
    startIndex: Math.max(0, Math.min(startIndex, Math.max(0, total - 1))),
    total,
    payloads: [...payloads],
    songIds: new Array(total).fill(""),
    playOrder: isPlaylistOrderValid(playOrder, total)
      ? [...playOrder]
      : Array.from({ length: total }, (_, i) => i),
    joinable: false,
    insertChain: Promise.resolve(),
    pipelines: new Map(),
    resolveLoopActive: false,
    rowIdentities: (rowIdentities ?? []).map((row) => ({ ...row })),
  };
  activeListRun = run;
  return run;
}

export function getActiveListRun(): ListRun | null {
  return activeListRun;
}

export function isListRunCurrent(run: ListRun | null | undefined): boolean {
  return !!run && activeListRun?.runId === run.runId;
}

/** True when taps may join this run's entry pipelines. */
export function isListRunJoinable(run: ListRun | null | undefined): boolean {
  if (!run) return false;
  return isListRunCurrent(run) && run.joinable;
}

/** True when the run covers `listIndex` for resolution and taps. */
export function listRunCoversIndex(run: ListRun, listIndex: number): boolean {
  return (
    listIndex >= run.startIndex &&
    listIndex < run.total &&
    listIndex < run.payloads.length
  );
}

/**
 * Publish the run for tap-joining once its initial queue has settled.
 * No-op on a superseded run. Never throws. The first publish also runs the
 * radio-handoff check: starting on the last track (or a one-track list)
 * has no following transition to arm/flip on.
 */
export function markListRunJoinable(run: ListRun): void {
  if (!isListRunCurrent(run)) return;
  const wasJoinable = run.joinable;
  run.joinable = true;
  if (!wasJoinable) void handleListQueueMediaTransition();
}

/**
 * Invalidate the active run. Runs synchronously inside
 * play()/playPlaylist()/playList()/stop() and the session resets. Never
 * throws. (The waiting-track store resets separately via resetListQueue,
 * mirroring radio's cancel/reset pair.)
 */
export function cancelListQueueWork(): void {
  listRunId++;
  activeListRun = null;
}

/** Clear the waiting-track store (entries + active flag) together with the run. */
export function resetListQueue(): void {
  useListQueueStore.getState().reset();
}

/**
 * Mark a list entry ready with its resolved song id, without inserting: the
 * start-track path calls this once the initial queue lands (its track is
 * already in the queue). No-op on a superseded run or an unknown index.
 */
export function markListEntryReady(
  run: ListRun,
  listIndex: number,
  songId: string,
): void {
  if (!isListRunCurrent(run)) return;
  if (listIndex < 0 || listIndex >= run.total) return;
  run.songIds[listIndex] = songId;
  useListQueueStore.getState().updateEntryStatus(listIndex, "ready");
}

/**
 * Reassign the run's play order after a reorder (shuffle toggle, tap
 * reshuffle, drawer move). Anything but a permutation of the run's indices,
 * or a superseded run, is rejected — the previous order stays. Returns
 * whether the order was taken.
 */
export function setListPlayOrder(
  run: ListRun,
  playOrder: readonly number[],
): boolean {
  if (!isListRunCurrent(run)) return false;
  if (!isPlaylistOrderValid(playOrder, run.playOrder.length)) return false;
  run.playOrder = [...playOrder];
  return true;
}

/**
 * Run a native-queue reorder serialized with the run's background inserts
 * (same link handoff as the entry pipelines): a toggle can never compute
 * moves against a queue an insert is shifting, and an insert can never land
 * mid-reorder at a stale position. In-flight downloads are neither
 * cancelled nor restarted — they simply wait their turn. Resolves false
 * when the run went stale before acquiring. Never blocks across runs.
 */
export async function withListInsertChain(
  run: ListRun,
  op: () => Promise<void>,
): Promise<boolean> {
  const previousInsert = run.insertChain;
  let releaseInsert!: () => void;
  run.insertChain = new Promise<void>((resolve) => {
    releaseInsert = resolve;
  });
  await previousInsert;
  try {
    if (!isListRunCurrent(run)) return false;
    await op();
    return true;
  } finally {
    releaseInsert();
  }
}

function setEntryStatus(run: ListRun, listIndex: number, status: ListEntryStatus): void {
  if (!isListRunCurrent(run)) return;
  useListQueueStore.getState().updateEntryStatus(listIndex, status);
}

/**
 * Resolve one list entry through the shared single-song pipeline (ready or
 * job-poll, busy retries and timeouts included). A failed entry retries on
 * the next call. Throws the resolve error, or JobPollingCancelledError when
 * the run was superseded or the server switched. Touches no queue state —
 * the start-track path inserts the result into the initial queue itself,
 * while background and tap paths go through ensureListEntryInserted.
 * `isCurrent` (the starting op's currency check) gates the pending-job
 * pointer: background resolutions register their jobs in the shared job
 * store but never touch the pointer. `onJob` lets the start path toast.
 */
export async function resolveListEntry(
  run: ListRun,
  listIndex: number,
  opts?: { isCurrent?: () => boolean; onJob?: (jobId: string) => void },
): Promise<{ song: Song; playbackToken: string }> {
  const payload = run.payloads[listIndex];
  if (!payload) {
    throw new Error("List entry has no playable identity");
  }
  if (!isListRunCurrent(run)) {
    throw new JobPollingCancelledError();
  }
  const store = useListQueueStore.getState();
  const entry = store.entries.find((item) => item.listIndex === listIndex);
  if (entry && (entry.status === "waiting" || entry.status === "failed")) {
    store.updateEntryStatus(listIndex, "resolving");
  }
  try {
    const resolved = await resolveStream(payload, {
      // NOTE: onJob fires synchronously right after resolveStream's own
      // generation check, so the job registration below can only ever run
      // while fresh — no check needed. The pending-job pointer belongs to
      // the starting op only (see opts).
      onJob: (jobId) => {
        useJobStore.getState().addJob(jobId, { payload });
        if (opts?.isCurrent?.()) {
          usePlaybackStore.getState().setPendingJobId(jobId);
        }
        opts?.onJob?.(jobId);
      },
    });
    if (!isListRunCurrent(run)) {
      throw new JobPollingCancelledError();
    }
    return resolved;
  } catch (error) {
    if (!isListRunCurrent(run) || isJobPollingCancelled(error)) {
      throw error;
    }
    setEntryStatus(run, listIndex, "failed");
    throw error;
  }
}

/**
 * Resolve one list entry and insert it at its play-order position, joining
 * the in-flight pipeline when one exists. The claim is synchronous: the
 * first caller owns the pipeline while every later caller (background
 * chain, tap, double tap) awaits the same promise — one resolve per entry,
 * one native insertion per entry, no competing rebuilds. The entry reads
 * ready only after the insertion succeeds; terminal failure releases
 * ownership so a retry starts fresh. Throws the resolve/insert error, or
 * JobPollingCancelledError when the run was superseded or the server
 * switched (stale work never inserts into, marks, or notifies a replaced
 * queue). Callers join joinable runs only (see isListRunJoinable).
 */
export function ensureListEntryInserted(
  run: ListRun,
  listIndex: number,
  opts?: { isCurrent?: () => boolean; onJob?: (jobId: string) => void },
): Promise<PlaybackTrack> {
  if (!run.payloads[listIndex]) {
    return Promise.reject(new Error("List entry has no playable identity"));
  }
  if (!isListRunCurrent(run)) {
    return Promise.reject(new JobPollingCancelledError());
  }
  const inFlight = run.pipelines.get(listIndex);
  if (inFlight) return inFlight;
  const status = useListQueueStore
    .getState()
    .entries.find((item) => item.listIndex === listIndex)?.status;
  if (status === "ready") {
    // Only the start-track path marks ready without a pipeline, and its
    // track is already in the queue: reject loudly rather than inserting a
    // duplicate. (The tap path skips ready entries before reaching here.)
    return Promise.reject(new Error("List entry is already inserted"));
  }
  const pipeline = runListEntryPipeline(run, listIndex, opts);
  run.pipelines.set(listIndex, pipeline);
  // Release ownership on terminal failure so a retry starts fresh (clearing
  // a dead run's entry is harmless). Fulfilled pipelines stay: late joiners
  // reuse the inserted track. This branch also guarantees the rejection is
  // always handled, even with no joiners.
  void pipeline.then(undefined, () => {
    if (run.pipelines.get(listIndex) === pipeline) {
      run.pipelines.delete(listIndex);
    }
  });
  return pipeline;
}

async function runListEntryPipeline(
  run: ListRun,
  listIndex: number,
  opts?: { isCurrent?: () => boolean; onJob?: (jobId: string) => void },
): Promise<PlaybackTrack> {
  try {
    const resolved = await resolveListEntry(run, listIndex, opts);
    if (!isListRunCurrent(run)) {
      throw new JobPollingCancelledError();
    }
    // Serialize the insert phase per run: the link handoff is synchronous,
    // so exactly one pipeline inserts at a time and each position derives
    // from a live snapshot that already includes every earlier insertion.
    // Stale waiters pass through, then throw at the currency check below.
    const previousInsert = run.insertChain;
    let releaseInsert!: () => void;
    run.insertChain = new Promise<void>((resolve) => {
      releaseInsert = resolve;
    });
    await previousInsert;
    try {
      if (!isListRunCurrent(run)) {
        throw new JobPollingCancelledError();
      }
      setEntryStatus(run, listIndex, "inserting");
      const track = await createPlaybackTrack(
        resolved.song,
        resolved.playbackToken,
      );
      if (!isListRunCurrent(run)) {
        throw new JobPollingCancelledError();
      }
      usePlaybackStore.getState().addTrackToMap(track);
      const [queue, activeIndex] = await Promise.all([
        TrackPlayer.getQueue(),
        TrackPlayer.getActiveMediaItemIndex(),
      ]);
      if (!isListRunCurrent(run)) {
        throw new JobPollingCancelledError();
      }
      const { trackMap } = usePlaybackStore.getState();
      // Live-derived position: before the first live list item ranked after
      // this entry in play order (else at the end), never ahead of the
      // upcoming manual picks. Removed songs are simply not live.
      const position = pendingInsertPosition({
        liveItems: (queue as PlaybackTrack[]).map((item) => ({
          songId: item.mediaId ?? item.song?.id ?? null,
          manual: isManualSource(
            item.mediaId ? trackMap[item.mediaId]?.source : undefined,
          ),
        })),
        activeIndex: activeIndex ?? null,
        playlistSongIds: run.songIds,
        playOrder: run.playOrder,
        playlistIndex: listIndex,
      });
      await TrackPlayer.insertMediaItem(position, track as any);
      if (!isListRunCurrent(run)) {
        throw new JobPollingCancelledError();
      }
      run.songIds[listIndex] = resolved.song.id;
      setEntryStatus(run, listIndex, "ready");
      usePlaybackStore.getState().notifyQueueUpdate();
      // A landed song frees a window slot (no-op while the background loop
      // owns this pipeline — it re-plans after its await settles).
      topUpListResolveWindow(run);
      return track;
    } finally {
      releaseInsert();
    }
  } catch (error) {
    if (!isListRunCurrent(run) || isJobPollingCancelled(error)) {
      throw error;
    }
    setEntryStatus(run, listIndex, "failed");
    // The failure changes the remaining count (failed entries are skipped):
    // re-run the handoff check (the last song failing may finish the list)
    // and top the window back up (failed entries hold no slot).
    requestHandoffRecheck();
    topUpListResolveWindow(run);
    throw error;
  }
}

/**
 * Top up the resolve window: keep the next LIST_RESOLVE_WINDOW unplayed
 * songs in play order resolved or resolving. One serial loop per run —
 * concurrent calls (transition + tap + toggle + failure) join the running
 * loop, which re-plans from a fresh snapshot after every entry settles, so
 * a toggle mid-download redirects the rest and a failure slides the window
 * forward (failed entries hold no slot; the in-flight entry is never
 * cancelled). Taps bypass the loop via ensure() (joining this loop's
 * pipelines, never duplicating them). Callers: list start, track
 * transitions (foreground + headless), list taps, shuffle toggles, drawer
 * reorders/removals, entry landings and failures. Stops silently on a
 * superseded run. Never throws.
 */
export function topUpListResolveWindow(run: ListRun): void {
  if (!isListRunJoinable(run) || run.resolveLoopActive) return;
  run.resolveLoopActive = true;
  void (async () => {
    try {
      while (isListRunCurrent(run)) {
        const snapshot = await snapshotLiveQueue(() => isListRunCurrent(run));
        if (!snapshot || !isListRunCurrent(run)) break;
        const picks = planListResolveWindow({
          liveSongIds: snapshot.liveSongIds,
          manualFlags: snapshot.manualFlags,
          activeIndex: snapshot.activeIndex,
          listSongIds: run.songIds,
          playOrder: run.playOrder,
          entries: useListQueueStore.getState().entries,
        });
        if (picks.length === 0) break;
        try {
          await ensureListEntryInserted(run, picks[0]!);
        } catch (error) {
          if (!isListRunCurrent(run) || isJobPollingCancelled(error)) break;
          // Recorded on the entry (tap retries; the pipeline already
          // re-ran the handoff check). Loop re-plans: failed holds no slot.
        }
      }
    } finally {
      run.resolveLoopActive = false;
    }
  })();
}

/** Top up the active list run's window, if any (drawer paths have no run). */
export function topUpActiveListResolveWindow(): void {
  const run = getActiveListRun();
  if (run) topUpListResolveWindow(run);
}

function listRunAdapter(run: ListRun): QueueReorderRun {
  return {
    getSongIds: () => run.songIds,
    getPlayOrder: () => run.playOrder,
    isCurrent: () => isListRunCurrent(run),
    isJoinable: () => isListRunJoinable(run),
    setPlayOrder: (next) => setListPlayOrder(run, next),
    withChain: (op) => withListInsertChain(run, op),
  };
}

/**
 * Move-only reorder for list mode, through the shared reorder core: same
 * lock + insert-chain discipline, per-move currency checks, track sleep
 * timer re-arm, and joint queue+index publish as the playlist path.
 */
export async function applyListReorder(
  run: ListRun,
  plan: (
    items: PlayOrderItem[],
    activeIndex: number,
    playOrder: readonly number[],
  ) => PlayOrderPlan | null,
  label: string,
  emptyQueuePlan?: () => number[] | null,
): Promise<void> {
  await applyQueueReorder(listRunAdapter(run), "list", plan, label, emptyQueuePlan);
}

/** Drawer-move play-order sync for list mode (no-op unless a list run is active). */
export async function syncListPlayOrderAfterDrawerMove(): Promise<void> {
  await syncQueuePlayOrderAfterDrawerMove("list", () => {
    const run = getActiveListRun();
    if (!run) return null;
    return listRunAdapter(run);
  });
  // The drawer skip changed the current song: re-aim the resolve window.
  topUpActiveListResolveWindow();
}

/** Fire-and-forget handoff re-check (entry failures; never throws). */
function requestHandoffRecheck(): void {
  void handleListQueueMediaTransition();
}

// --------------------------------------------------------------------------
// Continue-into-radio handoff (lists AND playlists).
//
// When a list is nearly finished (at most RADIO_HANDOFF_ARM_REMAINING
// unplayed songs), radio arms: recommendations seeded from its last song in
// play order are fetched early enough that the first radio commit lands
// before the list ends. The armed radio resolves in the background while
// the list keeps its mode and labels; once the last list song is current,
// the queue flips to radio and behaves as radio does from then on (manual
// picks stay, reseeds work, shuffle stays a no-op setting). Native repeat
// loops the list, so it blocks the flip — except when the current song is
// already a radio commit, where repeat-one still flips. Exclusions cover
// the track map plus every row identity of the run, resolved or not.
//
// Playlists keep their current path otherwise: the handoff only observes
// their runs, it never changes how they start, tap, or shuffle.
// --------------------------------------------------------------------------

type HandoffMode = "list" | "playlist";

// Single-flight handoff key (`<mode>:<runId>`, set when arming starts).
// Only one list/playlist is ever active, so a newer run's arm overwrites a
// dead run's key — no cross-talk, no explicit clearing.
let handoffKey: string | null = null;
// Key of the run whose flip already fired, so an arming fetch that lands
// after its own flip still applies its exclusions to its own tracks.
let flippedKey: string | null = null;

/**
 * Start the handoff radio session for one run: fetch seeded
 * recommendations, filter out list/queue songs, and leave radio resolving.
 * startSmartQueueRadio flips queueType to radio synchronously, so arm-time
 * callers pass their mode to restore in the same tick — before any render
 * or commit reads it — while the flip-time cold start passes null (radio
 * is already correct then). `isOurSession` stays true across the run's own
 * flip (via flippedKey) but no superseding start: every radio reset rides
 * on a play-op bump, so an unchanged op + an active store proves these
 * tracks are ours. Never throws (the fetch maps errors to []).
 */
async function startHandoffRadio(
  key: string,
  seedSongId: string,
  restoreQueueType: HandoffMode | null,
  isOurSession: () => boolean,
  rowIdentities: readonly HandoffSongIdentity[],
): Promise<void> {
  const opId = currentPlayOpId();
  handoffKey = key;
  const started = startSmartQueueRadio(undefined, seedSongId);
  if (restoreQueueType !== null) {
    usePlaybackStore.getState().setQueueType(restoreQueueType);
  }
  await started;
  if (currentPlayOpId() !== opId) return;
  if (!isOurSession()) return;
  if (!useSmartQueueStore.getState().isActive) {
    // Empty or failed fetch: no session started — clear so the next
    // transition retries.
    if (handoffKey === key) handoffKey = null;
    return;
  }
  // Exclude list/queue songs so radio never repeats them: every resolved
  // song in the track map (played, queued, or removed alike) PLUS every row
  // identity of the list/playlist, resolved or not — an unresolved row's
  // youtubeId/trackKey is known from its metadata before it resolves.
  const tracks = useSmartQueueStore.getState().tracks;
  const knownSongs: HandoffSongIdentity[] = [
    ...Object.values(usePlaybackStore.getState().trackMap).map((track) => ({
      songId: track.song.id,
      trackKey: track.song.trackKey,
      youtubeId: track.song.youtubeId,
    })),
    ...rowIdentities,
  ];
  const excluded = handoffExcludedTrackKeys({
    recs: tracks.map((track) => track.recommendation),
    knownSongs,
  });
  for (const id of excluded) {
    useSmartQueueStore.getState().cancelTrack(id);
  }
}

/**
 * Fresh live-queue snapshot (song ids + manual flags + active index), or
 * null when the run went stale during the read or the bridge failed.
 */
async function snapshotLiveQueue(
  isCurrent: () => boolean,
): Promise<{
  liveSongIds: (string | null)[];
  manualFlags: boolean[];
  activeIndex: number | null;
} | null> {
  try {
    const [queue, rawActive] = await Promise.all([
      TrackPlayer.getQueue(),
      TrackPlayer.getActiveMediaItemIndex(),
    ]);
    if (!isCurrent()) return null;
    const { trackMap } = usePlaybackStore.getState();
    const items = queue as PlaybackTrack[];
    return {
      liveSongIds: items.map((item) => item.mediaId ?? item.song?.id ?? null),
      manualFlags: items.map((item) =>
        isManualSource(
          item.mediaId ? trackMap[item.mediaId]?.source : undefined,
        ),
      ),
      activeIndex: rawActive ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Unplayed list songs from a fresh live snapshot, or null when the run went
 * stale during the read.
 */
async function snapshotRemaining(
  isCurrent: () => boolean,
  songIds: readonly string[],
  playOrder: readonly number[],
  unresolvedIndices: readonly number[],
): Promise<number | null> {
  const snapshot = await snapshotLiveQueue(isCurrent);
  if (!snapshot) return null;
  return countRemainingListSongs({
    liveSongIds: snapshot.liveSongIds,
    manualFlags: snapshot.manualFlags,
    activeIndex: snapshot.activeIndex,
    listSongIds: songIds,
    playOrder,
    unresolvedIndices,
  });
}

function unresolvedListIndices(): number[] {
  return useListQueueStore
    .getState()
    .entries.filter(
      (entry) =>
        entry.status === "waiting" ||
        entry.status === "resolving" ||
        entry.status === "inserting",
    )
    .map((entry) => entry.listIndex);
}

function unresolvedPlaylistIndices(
  run: PlaylistRun<Song, PlaybackTrack>,
): number[] {
  return [...run.entries.values()]
    .filter(
      (entry) =>
        entry.state === "pending" ||
        entry.state === "resolving" ||
        entry.state === "inserting",
    )
    .map((entry) => entry.playlistIndex);
}

/**
 * Flip one finished run to radio: kill the run, clear its identity, become
 * radio, and cold-start the handoff session unless this run already armed
 * (an arming fetch in flight counts — it will init). Recounts after the
 * repeat read: a background insert may have landed meanwhile. Never throws.
 */
async function flipRunToRadio(
  run: ListRun | PlaylistRun<Song, PlaybackTrack>,
  mode: HandoffMode,
  key: string,
): Promise<void> {
  const isCurrent =
    mode === "list"
      ? () => isListRunCurrent(run as ListRun)
      : () => isPlaylistRunCurrent(run as PlaylistRun<Song, PlaybackTrack>);
  // Repeat loops the list — it never ends, so radio never takes over. The
  // native mode reads fresh (exact, one bridge call); an unreadable player
  // flips anyway (its repeat state cannot loop anything). Exception: when
  // the current song is already a radio commit, repeat-one still flips —
  // the list behind it is finished (see handoffRepeatBlocksFlip).
  let repeat: RepeatMode | undefined;
  try {
    repeat = await TrackPlayer.getRepeatMode();
  } catch {
    repeat = undefined;
  }
  const repeatActive = repeat !== undefined && repeat !== RepeatMode.Off;
  if (!isCurrent()) return;
  if (usePlaybackStore.getState().queueType !== mode) return;
  const songIds =
    mode === "list"
      ? (run as ListRun).songIds
      : (run as PlaylistRun<Song, PlaybackTrack>).songIds;
  const playOrder =
    mode === "list"
      ? (run as ListRun).playOrder
      : (run as PlaylistRun<Song, PlaybackTrack>).playOrder;
  const rowIdentities =
    mode === "list"
      ? (run as ListRun).rowIdentities
      : (run as PlaylistRun<Song, PlaybackTrack>).rowIdentities;
  const snapshot = await snapshotLiveQueue(isCurrent);
  if (!snapshot) return;
  const remaining = countRemainingListSongs({
    liveSongIds: snapshot.liveSongIds,
    manualFlags: snapshot.manualFlags,
    activeIndex: snapshot.activeIndex,
    listSongIds: songIds,
    playOrder,
    unresolvedIndices:
      mode === "list"
        ? unresolvedListIndices()
        : unresolvedPlaylistIndices(run as PlaylistRun<Song, PlaybackTrack>),
  });
  if (!shouldFlipToRadio(remaining)) return;
  const currentKind = classifyHandoffCurrent({
    liveSongIds: snapshot.liveSongIds,
    manualFlags: snapshot.manualFlags,
    activeIndex: snapshot.activeIndex,
    listSongIds: songIds,
  });
  if (handoffRepeatBlocksFlip({ repeatActive, currentKind })) return;
  if (!isCurrent()) return;
  if (usePlaybackStore.getState().queueType !== mode) return;
  // Nothing in the list ever resolved (e.g. every start candidate failed):
  // there is no seed to continue from and nothing playing to continue
  // after — stay in list mode instead of flipping an empty queue to radio.
  const seed = handoffSeedSongId(songIds, playOrder);
  if (!seed) return;
  if (mode === "list") {
    cancelListQueueWork();
    resetListQueue();
    usePlaybackStore.getState().clearListMeta();
  } else {
    cancelPlaylistResolution();
    usePlaybackStore.getState().clearPlaylistMeta();
  }
  usePlaybackStore.getState().setQueueType("radio");
  flippedKey = key;
  // No transition follows the flip itself, so publish the mode now for the
  // drawer, skip availability, and headers.
  usePlaybackStore.getState().notifyQueueUpdate();
  if (handoffKey !== key) {
    void startHandoffRadio(key, seed, null, () => flippedKey === key, rowIdentities);
  }
}

async function handleListTransition(run: ListRun, key: string): Promise<void> {
  const isCurrent = () => isListRunCurrent(run);
  const remaining = await snapshotRemaining(
    isCurrent,
    run.songIds,
    run.playOrder,
    unresolvedListIndices(),
  );
  if (remaining === null || !isCurrent()) return;
  if (usePlaybackStore.getState().queueType !== "list") return;
  if (shouldFlipToRadio(remaining)) {
    await flipRunToRadio(run, "list", key);
    // Flipped (run dead) or aborted on recount (run still owns list mode):
    // only the aborted case still needs its window topped up.
    if (!isListRunCurrent(run) || usePlaybackStore.getState().queueType !== "list") {
      return;
    }
    topUpListResolveWindow(run);
    return;
  }
  // A new current song: slide the resolve window forward.
  topUpListResolveWindow(run);
  if (!shouldArmRadioHandoff(remaining)) return;
  if (handoffKey === key) return;
  const seed = handoffSeedSongId(run.songIds, run.playOrder);
  if (!seed) return;
  void startHandoffRadio(
    key,
    seed,
    "list",
    () => isListRunCurrent(run) || flippedKey === key,
    run.rowIdentities,
  );
}

async function handlePlaylistTransition(
  run: PlaylistRun<Song, PlaybackTrack>,
  key: string,
): Promise<void> {
  const isCurrent = () => isPlaylistRunCurrent(run);
  const remaining = await snapshotRemaining(
    isCurrent,
    run.songIds,
    run.playOrder,
    unresolvedPlaylistIndices(run),
  );
  if (remaining === null || !isCurrent()) return;
  if (usePlaybackStore.getState().queueType !== "playlist") return;
  if (shouldFlipToRadio(remaining)) {
    await flipRunToRadio(run, "playlist", key);
    // Flipped (run dead) or aborted on recount (run still owns playlist
    // mode): only the aborted case still needs its window topped up.
    if (
      !isPlaylistRunCurrent(run) ||
      usePlaybackStore.getState().queueType !== "playlist"
    ) {
      return;
    }
    resolvePlaylistEntriesInBackground(run);
    return;
  }
  // A new current song: slide the resolve window forward.
  resolvePlaylistEntriesInBackground(run);
  if (!shouldArmRadioHandoff(remaining)) return;
  if (handoffKey === key) return;
  const seed = handoffSeedSongId(run.songIds, run.playOrder);
  if (!seed) return;
  void startHandoffRadio(
    key,
    seed,
    "playlist",
    () => isPlaylistRunCurrent(run) || flippedKey === key,
    run.rowIdentities,
  );
}

/**
 * Continue-into-radio check for list and playlist modes. Runs on every
 * native track transition (foreground + headless, like the radio handler),
 * once when a run becomes joinable, and after a terminal entry failure
 * (the remaining count changes at all three moments with no transition in
 * between — start-on-last-track, one-track lists, last song failing):
 * arms the handoff radio when the list is nearly finished, flips to radio
 * once its last song is current, and tops up the mode's resolve-ahead
 * window. No-op in any other mode, on unjoinable runs, and when the run's
 * identity no longer matches the store. Never throws (listeners must not
 * fail).
 */
export async function handleListQueueMediaTransition(): Promise<void> {
  try {
    const store = usePlaybackStore.getState();
    if (store.queueType === "list") {
      const run = getActiveListRun();
      if (!run || !isListRunJoinable(run)) return;
      if (store.listMeta?.listId !== run.listId) return;
      await handleListTransition(run, `list:${run.runId}`);
    } else if (store.queueType === "playlist") {
      const run = getActivePlaylistRun<Song, PlaybackTrack>();
      if (!run || !isPlaylistRunJoinable(run)) return;
      if (store.playlistMeta?.playlistId !== run.playlistId) return;
      await handlePlaylistTransition(run, `playlist:${run.runId}`);
    }
  } catch (error) {
    console.error("[listQueueService] handoff transition error:", error);
  }
}
