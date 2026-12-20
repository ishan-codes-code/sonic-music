import {
  isPlaylistOrderValid,
  pendingInsertPosition,
  type PendingInsertLiveItem,
} from "../utils/playOrder";
import {
  PLAYLIST_RESOLVE_WINDOW,
  planListResolveWindow,
  type HandoffSongIdentity,
  type ListTapEntryStatus,
} from "../utils/listQueue";
import {
  isJobPollingCancelled,
  JobPollingCancelledError,
} from "./jobCancellation";

// --------------------------------------------------------------------------
// Playlist pending-track resolution (Local backend missing files).
//
// A playlist track with `streamUrl: ''` + `jobId` carries NO live job: the
// backend stopped starting downloads at playlist load, so the client starts
// each download on demand through the SAME single-song pipeline lists use
// (`resolveStream({ songId })`: POST /song/play; 'ready' inserts without
// polling, 'job' registers in the shared job store and polls), then slots
// the song into the native queue at its play-order position. Module-level run
// state (not per-hook): a playPlaylist()/play()/stop() from ANY component —
// or a server switch — invalidates in-flight resolutions before they can
// touch a replaced queue.
//
// Entry lifecycle: pending → resolving → inserting → ready, with failed for
// terminal resolution/insertion failures. An entry reads ready ONLY after its
// native insertion succeeds. Each entry owns at most one in-flight pipeline
// promise: a tap racing a background resolution joins the same pipeline —
// one resolve per song, one insertion per entry — instead of inserting twice
// or rebuilding the playlist. Terminal failure releases ownership so a retry
// starts fresh.
//
// Background entries resolve one at a time through the resolve-ahead window:
// only the next PLAYLIST_RESOLVE_WINDOW unplayed songs in current play order
// resolve eagerly (same rank/window planner as lists — ready-at-load rows
// hold their slots, failed and removed ones slide past), re-planned after
// every entry settles, so a mid-download toggle redirects the rest of the
// queue (taps still start immediately and join/share in-flight work).
// Entries beyond the window stay pending with no network call until playback
// advances, a tap starts them, or a toggle/reorder re-aims the window.
// Native insertions are additionally serialized per run: positions derive
// from a live queue snapshot, so a tap racing the background queue cannot
// compute from a stale snapshot and misorder the queue.
//
// Play order: the run owns the playlist indices in current play order
// (identity when unshuffled) plus the song id per playlist index. Shuffle
// toggles, tap reshuffles, and drawer moves reassign the slots of the
// affected LIVE items only (see playOrder.ts); still-downloading entries keep
// their slots and insert there. A reorder runs inside withPlaylistInsertChain
// so it can never race a background insert mid-computation — downloads are
// neither cancelled nor restarted by a toggle.
//
// This module stays dependency-light (relative-only imports, no native
// modules, no stores, no song/track types) so node:test executes this EXACT
// orchestration code. All heavy effects arrive through injected deps (see
// PlaylistPendingDeps): production wires the real resolver, stores, track
// builder, and RNTP calls once in usePlaylistPlayback.ts.
// --------------------------------------------------------------------------

export type PlaylistEntryState =
  | "pending"
  | "resolving"
  | "inserting"
  | "ready"
  | "failed";

export interface PlaylistPendingEntry<T = unknown> {
  playlistIndex: number;
  /**
   * Backend song id — the download starts on demand from this
   * (`POST /song/play { songId }`). The track's `jobId` is only the
   * pending-ness marker from the playlist payload: no job exists for it.
   */
  songId: string;
  state: PlaylistEntryState;
  /**
   * Owned resolve→insert pipeline. Claimed synchronously: joiners await it
   * instead of starting their own. Cleared on terminal failure so a retry
   * starts fresh; kept once fulfilled so late joiners reuse the track.
   */
  pipeline: Promise<T> | null;
}

export interface PlaylistPendingResolved<S = unknown> {
  song: S;
  playbackToken: string;
}

/**
 * Heavy side effects behind the entry pipeline. `S` is the resolved song
 * shape, `T` the native track shape (production: `Song`/`PlaybackTrack`).
 */
export interface PlaylistPendingDeps<S = unknown, T = unknown> {
  /**
   * Start (or fetch) one entry's download: `resolveStream({ songId })`
   * semantics — POST /song/play; 'ready' resolves with no polling, 'job'
   * fires `onJob` synchronously (pre-poll, like resolveStream) and then
   * polls. `shouldAbort` (run currency) aborts the poll.
   */
  resolveDownload(
    songId: string,
    callbacks: {
      shouldAbort: () => boolean;
      onJob: (jobId: string) => void;
    },
  ): Promise<PlaylistPendingResolved<S>>;
  registerJob(jobId: string, songId: string): void;
  createTrack(song: S, playbackToken: string): Promise<T>;
  addTrackToMap(track: T): void;
  /**
   * Live native queue snapshot for insert positioning: items in live order
   * with their manual flags, plus the active index (null when nothing is
   * playing).
   */
  getLiveQueueSnapshot(): Promise<{
    items: PendingInsertLiveItem[];
    activeIndex: number | null;
  }>;
  insertNativeTrack(position: number, track: T): Promise<void>;
  notifyQueueUpdate(): void;
  /**
   * Optional lifecycle notifications (production wires the radio-handoff
   * re-check through these — this module stays free of that import to
   * avoid a cycle). Fired once when a run first becomes joinable, and on
   * every terminal entry failure.
   */
  notifyRunJoinable?(run: PlaylistRun<S, T>): void;
  notifyEntryFailed?(run: PlaylistRun<S, T>): void;
}

export interface PlaylistRun<S = unknown, T = unknown> {
  runId: number;
  playlistId: string;
  /** Song id per playlist index (length total) for live→playlist mapping. */
  songIds: string[];
  /**
   * Every row's identity (songId/youtubeId/trackKey) for radio-handoff
   * exclusions — covers rows that never resolve, not just the track map.
   */
  rowIdentities: HandoffSongIdentity[];
  /**
   * Playlist indices in current play order (length total; identity when
   * unshuffled). Pending inserts and background resolution follow these
   * ranks; reorders reassign live slots through setPlaylistPlayOrder.
   */
  playOrder: number[];
  /** Pending entries by playlist index. */
  entries: Map<number, PlaylistPendingEntry<T>>;
  /** In-flight download resolves by songId — one resolve per song, however many entries (or taps) share it. */
  downloads: Map<string, Promise<PlaylistPendingResolved<S>>>;
  /** True while this run's single background resolve loop is running. */
  resolveLoopActive: boolean;
  deps: PlaylistPendingDeps<S, T>;
  /**
   * True once the initial queue has settled (loaded, or definitively
   * unloadable with background work kicked off). Taps join entry pipelines
   * only on joinable runs; anything earlier rebuilds the playlist instead of
   * inserting into a queue that is about to be replaced.
   */
  joinable: boolean;
  /**
   * Tail of the per-run insertion chain. Each insert phase awaits the
   * previous one, so positions always derive from a live snapshot no other
   * insert is shifting, and concurrent completions (a tap racing the
   * background queue) cannot misorder the queue.
   */
  insertChain: Promise<void>;
}

export interface PlaylistPendingInput {
  playlistIndex: number;
  songId: string;
}

export interface StartPlaylistRunOptions {
  /** Song id per playlist index; length mismatch reads as unknown everywhere. */
  songIds?: readonly string[];
  /** Initial play order; anything but a permutation reads as identity. */
  playOrder?: readonly number[];
  /** Every row's identity for handoff exclusions (resolved or not). */
  rowIdentities?: readonly HandoffSongIdentity[];
}

let playlistRunId = 0;
// The live run, tracked by identity only: currency checks compare runId, so
// the registry never needs the run's generic payload types.
let activeRun: { runId: number } | null = null;

/**
 * Start tracking a playlist load, superseding any previous run. The run
 * starts non-joinable: taps rebuild until markPlaylistRunJoinable publishes
 * the settled queue.
 */
export function startPlaylistRun<S, T>(
  playlistId: string,
  total: number,
  pending: PlaylistPendingInput[],
  deps: PlaylistPendingDeps<S, T>,
  options?: StartPlaylistRunOptions,
): PlaylistRun<S, T> {
  const initialOrder = options?.playOrder;
  const run: PlaylistRun<S, T> = {
    runId: ++playlistRunId,
    playlistId,
    songIds: options?.songIds?.length === total ? [...options.songIds] : [],
    rowIdentities: (options?.rowIdentities ?? []).map((row) => ({ ...row })),
    playOrder: isPlaylistOrderValid(initialOrder, total)
      ? [...initialOrder]
      : Array.from({ length: total }, (_, i) => i),
    entries: new Map(
      pending.map((entry) => [
        entry.playlistIndex,
        { ...entry, state: "pending" as const, pipeline: null },
      ]),
    ),
    downloads: new Map(),
    resolveLoopActive: false,
    deps,
    joinable: false,
    insertChain: Promise.resolve(),
  };
  activeRun = run;
  return run;
}

/**
 * The live run, if any. Callers instantiate `S`/`T` with their own song and
 * track shapes (exactly one production instantiation exists).
 */
export function getActivePlaylistRun<S, T>(): PlaylistRun<S, T> | null {
  return activeRun as PlaylistRun<S, T> | null;
}

export function isPlaylistRunCurrent<S, T>(
  run: PlaylistRun<S, T> | null | undefined,
): boolean {
  return !!run && activeRun?.runId === run.runId;
}

/** True when taps may join this run's entry pipelines. */
export function isPlaylistRunJoinable<S, T>(
  run: PlaylistRun<S, T> | null | undefined,
): boolean {
  if (!run) return false;
  return isPlaylistRunCurrent(run) && run.joinable;
}

/**
 * Publish the run for tap-joining once its initial queue has settled.
 * No-op on a superseded run. Never throws.
 */
export function markPlaylistRunJoinable<S, T>(run: PlaylistRun<S, T>): void {
  if (!isPlaylistRunCurrent(run)) return;
  const wasJoinable = run.joinable;
  run.joinable = true;
  if (!wasJoinable) run.deps.notifyRunJoinable?.(run);
}

/**
 * Invalidate the active run and stop every in-flight playlist poll. Runs
 * synchronously inside play()/playPlaylist()/stop() and the server-switch
 * session reset. Never throws.
 */
export function cancelPlaylistResolution(): void {
  playlistRunId++;
  activeRun = null;
}

export function getPlaylistEntryState<S, T>(
  run: PlaylistRun<S, T>,
  playlistIndex: number,
): PlaylistEntryState | null {
  if (!isPlaylistRunCurrent(run)) return null;
  return run.entries.get(playlistIndex)?.state ?? null;
}

/**
 * Mark a playlist entry ready without polling: the start-track path calls this
 * once the initial queue lands (its track is already in the queue), so a tap
 * joins nothing and ensure() rejects loudly instead of inserting a duplicate.
 * No-op on a superseded run or an unknown index.
 */
export function markPlaylistEntryReady<S, T>(
  run: PlaylistRun<S, T>,
  playlistIndex: number,
): void {
  if (!isPlaylistRunCurrent(run)) return;
  const entry = run.entries.get(playlistIndex);
  if (entry) entry.state = "ready";
}

/**
 * Reassign the run's play order after a reorder (shuffle toggle, tap
 * reshuffle, drawer move). Anything but a permutation of the run's indices,
 * or a superseded run, is rejected — the previous order stays. Returns
 * whether the order was taken.
 */
export function setPlaylistPlayOrder<S, T>(
  run: PlaylistRun<S, T>,
  playOrder: readonly number[],
): boolean {
  if (!isPlaylistRunCurrent(run)) return false;
  if (!isPlaylistOrderValid(playOrder, run.playOrder.length)) return false;
  run.playOrder = [...playOrder];
  return true;
}

/**
 * Run a native-queue reorder (or any queue-shape read+write) serialized with
 * the run's background inserts: same link handoff as the entry pipelines, so
 * a toggle can never compute moves against a queue an insert is shifting, and
 * an insert can never land mid-reorder at a stale position. In-flight
 * downloads are neither cancelled nor restarted — they simply wait their
 * turn. Resolves false when the run went stale before acquiring (the caller
 * then does nothing: its playlist is gone); an op throw propagates after
 * releasing. Never blocks across runs (each run owns a fresh chain).
 */
export async function withPlaylistInsertChain<S, T>(
  run: PlaylistRun<S, T>,
  op: () => Promise<void>,
): Promise<boolean> {
  const previousInsert = run.insertChain;
  let releaseInsert!: () => void;
  run.insertChain = new Promise<void>((resolve) => {
    releaseInsert = resolve;
  });
  await previousInsert;
  try {
    if (!isPlaylistRunCurrent(run)) return false;
    await op();
    return true;
  } finally {
    releaseInsert();
  }
}

// Bounded retries for transient download-START failures (the POST itself
// never produced a job): 3 attempts total with 1s/2s backoff, mirroring the
// polling path's network-error handling. Once a job exists, failures are
// poll-phase failures — the polling loop already retries network drops
// internally, so terminal ones mark the entry failed without re-starting.
const MAX_DOWNLOAD_START_ATTEMPTS = 3;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Backoff sleep that aborts promptly when `isStale` flips (run replaced). */
async function sleepUnlessStale(
  ms: number,
  isStale: () => boolean,
): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (isStale()) {
      throw new JobPollingCancelledError();
    }
    await sleep(Math.min(100, Math.max(0, end - Date.now())));
  }
  if (isStale()) {
    throw new JobPollingCancelledError();
  }
}

function getOrResolveDownload<S, T>(
  run: PlaylistRun<S, T>,
  entry: PlaylistPendingEntry<T>,
  onJob?: (jobId: string) => void,
): Promise<PlaylistPendingResolved<S>> {
  const inFlight = run.downloads.get(entry.songId);
  if (inFlight) return inFlight;
  const isStale = () => !isPlaylistRunCurrent(run);
  let jobStarted = false;
  const created = (async (): Promise<PlaylistPendingResolved<S>> => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await run.deps.resolveDownload(entry.songId, {
          shouldAbort: isStale,
          // Fires synchronously when the POST returns { type: 'job' }
          // (pre-poll, like resolveStream): the first resolver registers
          // the job in the shared job store (the loading indicator reads
          // progress from there) and hands the job id to the owning caller
          // (start/tap pending-job pointer); joiners reuse the same
          // promise. 'ready' never fires this. Never register on behalf
          // of a run that has already been replaced: the shared registry
          // would keep an ownerless waiting row after the job finishes.
          onJob: (jobId) => {
            jobStarted = true;
            if (isStale()) return;
            run.deps.registerJob(jobId, entry.songId);
            onJob?.(jobId);
          },
        });
      } catch (error) {
        if (
          isStale() ||
          isJobPollingCancelled(error) ||
          jobStarted ||
          attempt + 1 >= MAX_DOWNLOAD_START_ATTEMPTS
        ) {
          throw error;
        }
        await sleepUnlessStale(1000 * 2 ** attempt, isStale);
      }
    }
  })();
  run.downloads.set(entry.songId, created);
  const settle = () => {
    if (run.downloads.get(entry.songId) === created) {
      run.downloads.delete(entry.songId);
    }
  };
  void created.then(settle, settle);
  return created;
}

/**
 * Resolve one pending entry on demand (POST /song/play { songId }: 'ready'
 * returns with no polling, 'job' polls — busy retries, timeouts, and
 * failure marking included). Transient download-start failures (the POST
 * produced no job) retry with bounded backoff cancellable on run
 * replacement; the entry is marked failed only once retries are exhausted.
 * A failed entry retries on the next call.
 * Throws the resolve error, or JobPollingCancelledError when the run was
 * superseded or the server switched. Touches no queue state — the
 * start-track path inserts the result into the initial queue itself, while
 * background and tap paths go through ensurePlaylistEntryInserted.
 * `opts.onJob` fires only when this call starts the download AND the POST
 * returns a job (joiners' callbacks are ignored): the pending-job pointer
 * belongs to the starting caller only — background resolutions register
 * their jobs in the shared job store but never touch the pointer.
 */
export async function resolvePlaylistEntry<S, T>(
  run: PlaylistRun<S, T>,
  playlistIndex: number,
  opts?: { onJob?: (jobId: string) => void },
): Promise<PlaylistPendingResolved<S>> {
  const entry = run.entries.get(playlistIndex);
  if (!entry) {
    throw new Error("Unknown playlist entry");
  }
  if (!isPlaylistRunCurrent(run)) {
    throw new JobPollingCancelledError();
  }
  if (entry.state === "pending" || entry.state === "failed") {
    entry.state = "resolving";
  }
  try {
    return await getOrResolveDownload(run, entry, opts?.onJob);
  } catch (error) {
    if (!isPlaylistRunCurrent(run) || isJobPollingCancelled(error)) {
      throw error;
    }
    entry.state = "failed";
    throw error;
  }
}

/**
 * Resolve one pending entry and insert it at its playlist-order position,
 * joining the in-flight pipeline when one exists. The claim is synchronous:
 * the first caller owns the pipeline while every later caller (background
 * loop, tap, double tap) awaits the same promise — one resolve per song, one
 * native insertion per entry, no competing rebuilds. The entry reads ready
 * only after the insertion succeeds; terminal failure releases ownership so
 * a retry starts fresh. Throws the resolve/insert error, or
 * JobPollingCancelledError when the run was superseded or the server
 * switched (stale work never inserts into, marks, or notifies a replaced
 * queue). Callers join joinable runs only (see isPlaylistRunJoinable).
 * `opts.onJob` (tap pending-job pointer) fires only for the pipeline owner
 * when the POST returns a job; joiners' callbacks are ignored.
 */
export function ensurePlaylistEntryInserted<S, T>(
  run: PlaylistRun<S, T>,
  playlistIndex: number,
  opts?: { onJob?: (jobId: string) => void },
): Promise<T> {
  const entry = run.entries.get(playlistIndex);
  if (!entry) {
    return Promise.reject(new Error("Unknown playlist entry"));
  }
  if (!isPlaylistRunCurrent(run)) {
    return Promise.reject(new JobPollingCancelledError());
  }
  if (entry.pipeline) return entry.pipeline;
  if (entry.state === "ready") {
    // Only the start-track path marks ready without a pipeline, and its
    // track is already in the queue: reject loudly rather than inserting a
    // duplicate. (The tap path skips ready entries before reaching here.)
    return Promise.reject(new Error("Playlist entry is already inserted"));
  }
  const pipeline = runEntryPipeline(run, entry, opts?.onJob);
  entry.pipeline = pipeline;
  // Release ownership on terminal failure so a retry starts fresh (clearing
  // a dead run's entry is harmless). Fulfilled pipelines stay: late joiners
  // reuse the inserted track. This branch also guarantees the rejection is
  // always handled, even with no joiners.
  void pipeline.then(undefined, () => {
    if (entry.pipeline === pipeline) {
      entry.pipeline = null;
    }
  });
  return pipeline;
}

async function runEntryPipeline<S, T>(
  run: PlaylistRun<S, T>,
  entry: PlaylistPendingEntry<T>,
  onJob?: (jobId: string) => void,
): Promise<T> {
  try {
    const resolved = await resolvePlaylistEntry(run, entry.playlistIndex, {
      onJob,
    });
    if (!isPlaylistRunCurrent(run)) {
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
      if (!isPlaylistRunCurrent(run)) {
        throw new JobPollingCancelledError();
      }
      entry.state = "inserting";
      const track = await run.deps.createTrack(
        resolved.song,
        resolved.playbackToken,
      );
      if (!isPlaylistRunCurrent(run)) {
        throw new JobPollingCancelledError();
      }
      run.deps.addTrackToMap(track);
      const snapshot = await run.deps.getLiveQueueSnapshot();
      if (!isPlaylistRunCurrent(run)) {
        throw new JobPollingCancelledError();
      }
      // Live-derived position: before the first live playlist item ranked
      // after this entry in play order (else at the end), never ahead of
      // the upcoming manual picks. Removed songs are simply not live.
      const position = pendingInsertPosition({
        liveItems: snapshot.items,
        activeIndex: snapshot.activeIndex,
        playlistSongIds: run.songIds,
        playOrder: run.playOrder,
        playlistIndex: entry.playlistIndex,
      });
      await run.deps.insertNativeTrack(position, track);
      if (!isPlaylistRunCurrent(run)) {
        throw new JobPollingCancelledError();
      }
      entry.state = "ready";
      run.deps.notifyQueueUpdate();
      // A landed song frees a window slot (no-op while the background loop
      // owns this pipeline — it re-plans after its await settles).
      resolvePlaylistEntriesInBackground(run);
      return track;
    } finally {
      releaseInsert();
    }
  } catch (error) {
    if (!isPlaylistRunCurrent(run) || isJobPollingCancelled(error)) {
      throw error;
    }
    entry.state = "failed";
    run.deps.notifyEntryFailed?.(run);
    // The failure changes the remaining count (failed entries are skipped)
    // and frees no slot it never held — still, the window slides past it,
    // so re-plan (the loop re-plans after its own await settles; this
    // covers tap-owned pipelines landing with no loop running).
    resolvePlaylistEntriesInBackground(run);
    throw error;
  }
}

/**
 * Fire-and-forget background resolution: join (or start) the entry pipeline.
 * Silent on failure and cancellation — the entry retries when tapped; the
 * shared job store holds the job state. Never throws, never touches
 * a superseded run's queue.
 */
export function resolvePlaylistEntryInBackground<S, T>(
  run: PlaylistRun<S, T>,
  playlistIndex: number,
): void {
  void ensurePlaylistEntryInserted(run, playlistIndex).then(undefined, (error: unknown) => {
    if (!isPlaylistRunCurrent(run) || isJobPollingCancelled(error)) return;
    // Terminal failure is already recorded on the entry; the track retries
    // when tapped.
  });
}

/**
 * Map one run entry to the window planner's status. `pending` is the
 * planner's `waiting` (startable now); every other state maps 1:1.
 */
function toWindowStatus(state: PlaylistEntryState): ListTapEntryStatus {
  return state === "pending" ? "waiting" : state;
}

/**
 * Fire-and-forget background resolution through the resolve-ahead window:
 * keep the next PLAYLIST_RESOLVE_WINDOW unplayed songs in current play order
 * resolved or resolving, strictly one at a time — each entry's download
 * starts only after the previous entry has fully landed (or terminally
 * failed), so queued entries never burn their poll timeout while waiting,
 * and one failed download never starves the rest of the playlist. One
 * serial loop per run: concurrent kicks (transition + tap + toggle +
 * failure) join the running loop, which re-plans from a fresh snapshot
 * after every entry settles, so a toggle that lands mid-download redirects
 * the rest of the queue and a failure slides the window forward (failed
 * entries hold no slot; the in-flight entry is never cancelled). Taps
 * bypass the loop — ensure() starts (or joins) immediately — and the loop
 * simply joins tap-owned pipelines when it reaches them. Entries beyond the
 * window stay pending with no network call. Callers: playlist start, track
 * transitions (foreground + headless), playlist taps, shuffle toggles,
 * drawer reorders/removals, entry landings and failures. Stops silently on
 * a superseded run. Never throws.
 */
export function resolvePlaylistEntriesInBackground<S, T>(
  run: PlaylistRun<S, T>,
): void {
  if (!isPlaylistRunJoinable(run) || run.resolveLoopActive) return;
  run.resolveLoopActive = true;
  void (async () => {
    try {
      while (isPlaylistRunCurrent(run)) {
        let snapshot: {
          items: PendingInsertLiveItem[];
          activeIndex: number | null;
        };
        try {
          snapshot = await run.deps.getLiveQueueSnapshot();
        } catch {
          // Bridge failed: taps retry, and the next trigger re-plans.
          break;
        }
        if (!isPlaylistRunCurrent(run)) break;
        const total = run.playOrder.length;
        const entries: { listIndex: number; status: ListTapEntryStatus }[] =
          new Array(total);
        for (let i = 0; i < total; i++) {
          const state = run.entries.get(i)?.state;
          // No entry means a ready-at-load row (or an unplayable one): read
          // it as ready and let the planner's live check decide — live
          // rows hold their window slots, removed ones slide past.
          entries[i] = {
            listIndex: i,
            status: state === undefined ? "ready" : toWindowStatus(state),
          };
        }
        const picks = planListResolveWindow({
          liveSongIds: snapshot.items.map((item) => item.songId),
          manualFlags: snapshot.items.map((item) => item.manual),
          activeIndex: snapshot.activeIndex,
          listSongIds: run.songIds,
          playOrder: run.playOrder,
          entries,
          windowSize: PLAYLIST_RESOLVE_WINDOW,
        });
        if (picks.length === 0) break;
        try {
          await ensurePlaylistEntryInserted(run, picks[0]!);
        } catch (error) {
          if (!isPlaylistRunCurrent(run) || isJobPollingCancelled(error)) {
            break;
          }
          // Recorded on the entry (tap retries). Loop re-plans: failed
          // holds no slot.
        }
      }
    } finally {
      run.resolveLoopActive = false;
    }
  })();
}

/** Kick the active playlist run's window, if any (drawer paths have no run). */
export function topUpActivePlaylistResolveWindow(): void {
  const run = getActivePlaylistRun();
  if (run) resolvePlaylistEntriesInBackground(run);
}
