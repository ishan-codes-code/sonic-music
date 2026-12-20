import TrackPlayer from "@rntp/player";
import type { MediaItem } from "@rntp/player";
import { getRecommendations } from "../api/recommendationApi";
import type { TasteSignalType } from "../api/recommendationApi";
import { resolveStream } from "../api/playbackApi";
import { usePlaybackStore } from "../store/usePlaybackStore";
import { useSmartQueueStore } from "../store/useSmartQueueStore";
import type { SmartQueueTrack } from "../types";
import { createPlaybackTrack } from "../utils/playbackHelpers";
import {
  collectStaleTailMediaIds,
  queuedMediaIdsIncludeSong,
} from "../utils/streamHelpers";
import {
  buildResolvePayload,
  isSoftTrackMatch,
} from "../utils/resolvePayload";
import {
  extractYear,
  formatDuration,
  upgradeArtwork,
} from "@/features/search/utils/itunesHelpers";
import type { CleanedSearchResult } from "@/features/search";

const MIN_NATIVE_QUEUE_AHEAD = 7;
const MIN_PREPARED_QUEUE_WINDOW = 10;
const DEFAULT_RECOMMENDATION_LIMIT = 50;
const RESOLVE_LOOKAHEAD = 9;
const RESEED_DEBOUNCE_MS = 1500;
const TASTE_SIGNAL_WAIT_MS = 3000;
const ENRICH_TIMEOUT_MS = 5000;

const hasStartedPlayback = { current: false };
const resolvingBatch = { current: new Set<string>() };
const enrichingBatch = { current: new Set<string>() };
const isResolving = { current: false };
const isFetchingRecommendations = { current: false };
const isHandlingTransition = { current: false };
let recommendationEpoch = 0;
let reseedTimer: ReturnType<typeof setTimeout> | null = null;
let pendingReseedSignals: Promise<unknown>[] = [];
let pendingReseedSignalType: TasteSignalType = "manual_queue";
let trimStaleRadioTail = false;
const isTrimmingTail = { current: false };
// Anchor seed for this radio session: the tapped song's id, sent as
// `seedSongId` on every /recommend fetch (first load, append, reseed,
// retry). Cleared with the rest of the session state below.
let radioAnchorSongId: string | null = null;

function resetRuntime() {
  hasStartedPlayback.current = false;
  resolvingBatch.current.clear();
  enrichingBatch.current.clear();
  isResolving.current = false;
  isFetchingRecommendations.current = false;
  isHandlingTransition.current = false;
  radioAnchorSongId = null;
  // A fresh session also supersedes recommendation work: an already-executing
  // re-seed must not drop the new session's tracks (see executeReseed).
  recommendationEpoch += 1;
  trimStaleRadioTail = false;
  isTrimmingTail.current = false;
  if (reseedTimer) clearTimeout(reseedTimer);
  reseedTimer = null;
  pendingReseedSignals = [];
}

// ─── Session generation ─────────────────────────────────────────────────────
// Bumped by cancelSmartQueueWork() during the server-switch session reset
// (always together with the polling/session bumps, in one synchronous block).
// Every async path below captures it at entry and re-checks after awaits:
// a stale path must not update the new session's store, touch the native
// queue, or release module-level flags/sets that the new session may own
// (the switch's resetRuntime already cleared them). Stale paths exit silently
// without chaining further work; the new session drives its own chains.

let radioGeneration = 0;

/** Invalidate in-flight smart-queue fetches. Never throws. */
export function cancelSmartQueueWork(): void {
  radioGeneration++;
}

function getSmartQueueWindowLength(tracks: SmartQueueTrack[]) {
  const { cancelledIds } = useSmartQueueStore.getState();

  return tracks.filter(
    (track) => track.status !== "failed" && !cancelledIds.has(track.id),
  ).length;
}

// Lazy enrichment: tracks waiting for work, in queue order — either still
// needing their iTunes lookup ("enriching") or already enriched and ready to
// resolve ("resolving"). processBatch picks the first and enriches it just
// before resolving, one at a time.
function getPendingTracks(): SmartQueueTrack[] {
  const { tracks, cancelledIds } = useSmartQueueStore.getState();

  return tracks.filter(
    (track) =>
      (track.status === "resolving" || track.status === "enriching") &&
      !track.jobId &&
      !track.song &&
      !resolvingBatch.current.has(track.id) &&
      !cancelledIds.has(track.id),
  );
}

function getRemainingNativeTracks(
  queueLength: number,
  activeIndex: number | null | undefined,
) {
  if (queueLength === 0) return 0;
  return Math.max(queueLength - ((activeIndex ?? 0) + 1), 0);
}

// Remove the stale committed radio tail: every non-manual item after the
// current song and its contiguous manual block. Never touches the current
// song, manual picks (trackMap playNext/addToQueue), or items without a
// mediaId (unverifiable). Each removal re-resolves the item's CURRENT index
// from the live queue by mediaId, strictly after the live active item, so a
// manual add landing mid-trim can never shift a removal onto the wrong item —
// and an upcoming duplicate of the active song is removed without touching
// the active item itself. Returns false when the session moved
// on — the caller must bail WITHOUT clearing the flag (a reset already
// cleared it, or a newer re-seed owns it). Otherwise returns the number of
// items actually removed. Succeeded removals sync to trackMap even on a
// mid-loop throw (fresh session only — a stale trim must not touch the new
// session's map). Map entries are deleted only for removed ids that no longer
// appear anywhere in the live queue: a removed upcoming duplicate shares its
// entry with the copy still queued (e.g. the active tapped song).
async function trimStaleTail(
  queue: MediaItem[],
  activeIndex: number | null | undefined,
  generation: number,
  epoch: number,
): Promise<number | false> {
  const { trackMap } = usePlaybackStore.getState();
  const isManual = (mediaId?: string) => {
    const source = mediaId ? trackMap[mediaId]?.source : undefined;
    return source === "playNext" || source === "addToQueue";
  };

  const stale = collectStaleTailMediaIds(queue, activeIndex, isManual);

  const removedIds: string[] = [];
  try {
    for (let i = stale.length - 1; i >= 0; i--) {
      if (generation !== radioGeneration) {
        trimStaleRadioTail = false;
        return false;
      }
      if (epoch !== recommendationEpoch) return false;
      const mediaId = stale[i];
      const liveQueue = await TrackPlayer.getQueue();
      const liveActiveIndex = await TrackPlayer.getActiveMediaItemIndex();
      if (generation !== radioGeneration) {
        trimStaleRadioTail = false;
        return false;
      }
      if (epoch !== recommendationEpoch) return false;
      const liveIndex = liveQueue.findIndex(
        (item, idx) => idx > (liveActiveIndex ?? -1) && item.mediaId === mediaId,
      );
      if (liveIndex === -1) continue;
      const liveSource =
        usePlaybackStore.getState().trackMap[mediaId]?.source;
      if (liveSource === "playNext" || liveSource === "addToQueue") continue;
      await TrackPlayer.removeMediaItem(liveIndex);
      removedIds.push(mediaId);
    }
  } finally {
    if (generation === radioGeneration && removedIds.length > 0) {
      const liveQueue = await TrackPlayer.getQueue();
      if (generation === radioGeneration) {
        const liveIds = new Set(
          liveQueue.map((item) => item.mediaId).filter(Boolean),
        );
        usePlaybackStore.getState().removeTracksFromMap(
          removedIds.filter((id) => !liveIds.has(id)),
        );
        // Trims that commit nothing still change the queue — refresh the
        // drawer even when no new tracks were added.
        usePlaybackStore.getState().notifyQueueUpdate();
      }
    }
  }
  return removedIds.length;
}

/**
 * Song-tap trim: drop the old session's upcoming tail (every non-manual item
 * after the active song, including upcoming duplicates of the tapped song)
 * while keeping manual picks in place. The active item and its trackMap
 * entry survive. Takes the same trim claim as the re-seed path so the two
 * can never overlap — when a re-seed trim is already in flight it covers the
 * same tail (duplicates included), so this returns 0 instead of waiting.
 * Returns false when the session moved on mid-trim.
 */
export async function trimTailForSongTap(): Promise<number | false> {
  const generation = radioGeneration;
  const epoch = recommendationEpoch;
  if (isTrimmingTail.current) return 0;
  isTrimmingTail.current = true;
  try {
    const queue = await TrackPlayer.getQueue();
    const activeIndex = await TrackPlayer.getActiveMediaItemIndex();
    if (generation !== radioGeneration || epoch !== recommendationEpoch) {
      return false;
    }
    return await trimStaleTail(queue, activeIndex, generation, epoch);
  } finally {
    if (generation === radioGeneration) {
      isTrimmingTail.current = false;
    }
  }
}

async function tryFillRNTPQueue() {
  const storeState = useSmartQueueStore.getState();
  if (!storeState.isActive) return;
  const generation = radioGeneration;

  try {
    const queue = await TrackPlayer.getQueue();
    const activeIndex = await TrackPlayer.getActiveMediaItemIndex();
    const currentQueueLength = queue.length;
    let remainingNative = getRemainingNativeTracks(queue.length, activeIndex);
    const queuedMediaIds = new Set(
      queue.map((item) => item.mediaId).filter(Boolean),
    );

    if (generation !== radioGeneration) {
      trimStaleRadioTail = false;
      return;
    }

    // Ready tracks already sitting in the native queue are consumed, not
    // committable: removing them (instead of skipping) keeps them from
    // clogging the smart-queue window forever.
    const readyTracks: SmartQueueTrack[] = [];
    const staleIds: string[] = [];
    for (const t of storeState.tracks) {
      if (
        t.status !== "ready" ||
        !t.song ||
        storeState.cancelledIds.has(t.id)
      ) {
        continue;
      }
      // Song-id membership: a manual pick of the same song (unique media id)
      // already covers it, so radio must not commit a duplicate.
      if (queuedMediaIdsIncludeSong(queuedMediaIds, t.song.id)) {
        staleIds.push(t.id);
      } else {
        readyTracks.push(t);
      }
    }
    if (staleIds.length > 0) storeState.removeTracks(staleIds);

    // A re-seed marked the committed radio tail stale: drop it as soon as a
    // fresh track is ready, so the queue never goes empty if the fetch had
    // failed. The trim keeps the current song and manual picks. One trim at
    // a time: overlapping fills would remove by shifted indices. Runs even
    // when the pre-trim budget is 0 (a full stale tail leaves no room) —
    // the budget below is recomputed from the trimmed queue.
    let trimmedCount = 0;
    if (
      trimStaleRadioTail &&
      readyTracks.length > 0 &&
      !isTrimmingTail.current
    ) {
      isTrimmingTail.current = true;
      try {
        const removed = await trimStaleTail(
          queue,
          activeIndex,
          generation,
          recommendationEpoch,
        );
        if (removed === false) return;
        trimStaleRadioTail = false;
        trimmedCount = removed;
        remainingNative = Math.max(remainingNative - removed, 0);
      } finally {
        // An old op must not clear a newer session's claim (a reset already
        // cleared it then). On a throw the flag above stays set, so a later
        // fill retries the trim; removals that succeeded stay removed.
        if (generation === radioGeneration) isTrimmingTail.current = false;
      }
    }

    // Late commit: only top the native queue up to MIN_NATIVE_QUEUE_AHEAD;
    // the rest stay ready in the store for later transitions. Always commit
    // one when dry so the queue never runs empty.
    const commitBudget =
      remainingNative === 0
        ? MIN_NATIVE_QUEUE_AHEAD
        : Math.max(MIN_NATIVE_QUEUE_AHEAD - remainingNative, 0);
    const toCommit = readyTracks.slice(0, commitBudget);

    const playbackStore = usePlaybackStore.getState();
    const addedTrackIds: string[] = [];

    for (const track of toCommit) {
      if (generation !== radioGeneration) return;
      if (!track.song) continue;

      const playbackTrack = await createPlaybackTrack(track.song, track.playbackToken || "");

      // A stale fill must not add old-server tracks to RNTP, change the
      // current song, or pollute the new session's trackMap.
      if (generation !== radioGeneration) return;

      // Dropped mid-fill (e.g. a re-seed cleared the store while this track
      // was resolving): skip before touching the native queue or trackMap.
      if (
        !useSmartQueueStore.getState().tracks.some((t) => t.id === track.id)
      ) {
        continue;
      }

      if (!hasStartedPlayback.current && currentQueueLength === 0) {
        hasStartedPlayback.current = true;
        await TrackPlayer.setMediaItems([playbackTrack as any]);
        await TrackPlayer.play();
        playbackStore.setCurrentSong(track.song, playbackTrack);
      } else {
        await TrackPlayer.addMediaItem(playbackTrack as any);
      }

      playbackStore.addTrackToMap(playbackTrack);
      addedTrackIds.push(track.id);
    }

    // Never remove tracks from the new store by stale ids, nor notify a
    // queue update the new session did not cause.
    if (generation !== radioGeneration) return;

    if (addedTrackIds.length > 0) {
      storeState.removeTracks(addedTrackIds);
      playbackStore.notifyQueueUpdate();
      console.log(
        `[smartQueueService] committed ${addedTrackIds.length} track(s), ahead=${remainingNative + addedTrackIds.length}`,
      );
      // A trim just freed resolve-cap room: resume resolving now.
      // processBatch's finally already chains after a resolve, but that
      // chained call can observe pre-trim counts and stop at the cap —
      // this one runs after the trim+commit landed.
      if (trimmedCount > 0) void processBatch();
    }
  } catch (error) {
    console.error("[smartQueueService] tryFillRNTPQueue error:", error);
  }
}

async function processBatch() {
  const storeState = useSmartQueueStore.getState();
  if (!storeState.isActive || isResolving.current) return;
  const generation = radioGeneration;
  const epoch = recommendationEpoch;

  if (getPendingTracks().length === 0) return;

  // Resolve look-ahead cap: only resolve while native-ahead + ready-in-store
  // stays below RESOLVE_LOOKAHEAD. Commits and transitions re-trigger this,
  // so hitting the cap just pauses resolution instead of stalling it.
  // Lazy enrichment runs inside this same cap, just before resolving.
  const queue = await TrackPlayer.getQueue();
  const activeIndex = await TrackPlayer.getActiveMediaItemIndex();
  if (generation !== radioGeneration) return;
  const readyInStore = useSmartQueueStore
    .getState()
    .tracks.filter((t) => t.status === "ready").length;
  const nativeAhead = getRemainingNativeTracks(queue.length, activeIndex);
  // A flagged stale tail is about to be replaced, so it never blocks
  // resolving; the first ready track triggers the trim that clears it.
  const capped =
    !trimStaleRadioTail && nativeAhead + readyInStore >= RESOLVE_LOOKAHEAD;
  if (capped) return;

  // Re-check and re-pick after the awaits: a concurrent batch may have
  // claimed isResolving meanwhile, and the entry snapshot may be stale.
  if (!useSmartQueueStore.getState().isActive || isResolving.current) return;
  const pendingTracks = getPendingTracks();
  if (pendingTracks.length === 0) return;
  isResolving.current = true;
  const track = pendingTracks[0];
  resolvingBatch.current.add(track.id);

  try {
    if (useSmartQueueStore.getState().cancelledIds.has(track.id)) {
      useSmartQueueStore
        .getState()
        .updateTrackStatus(track.id, { status: "failed" });
      return;
    }

    // Lazy iTunes lookup: enrich the next track in queue order just before
    // resolving it, one at a time, under the same cap above. A failed or
    // stale lookup never stalls the loop — the finally below always chains
    // to the next track while this generation is current.
    let currentTrack = track;
    if (track.status === "enriching") {
      await enrichTrack(track);
      if (generation !== radioGeneration) return;
      if (epoch !== recommendationEpoch) return;
      const live = useSmartQueueStore
        .getState()
        .tracks.find((t) => t.id === track.id);
      if (!live) return;
      if (useSmartQueueStore.getState().cancelledIds.has(track.id)) {
        useSmartQueueStore
          .getState()
          .updateTrackStatus(track.id, { status: "failed" });
        return;
      }
      if (live.status === "failed") return;
      if (live.status === "enriching") {
        // Enrichment left it untouched (already claimed elsewhere): fall
        // back to the raw recommendation so the loop still makes progress.
        useSmartQueueStore.getState().updateTrackStatus(track.id, {
          status: "resolving",
          enrichedTrack: null,
        });
        currentTrack = {
          ...live,
          status: "resolving",
          enrichedTrack: null,
        };
      } else {
        currentTrack = live;
      }
    }

    const payload = buildResolvePayload(currentTrack);
    const resolveStart = Date.now();
    // NOTE: onJob fires synchronously right after resolveStream's own
    // generation check, so it can only ever run while fresh — no check needed.
    const { song, playbackToken } = await resolveStream(payload, {
      onJob: (jobId) => {
        useSmartQueueStore
          .getState()
          .updateTrackStatus(track.id, { status: "resolving", jobId });
      },
    });

    // A stale resolve must not write its song into the new session's store
    // (track ids can collide across sessions via shared recommendations).
    if (generation !== radioGeneration) return;

    if (useSmartQueueStore.getState().cancelledIds.has(track.id)) {
      useSmartQueueStore
        .getState()
        .updateTrackStatus(track.id, { status: "failed" });
      return;
    }

    useSmartQueueStore
      .getState()
      .updateTrackStatus(track.id, { status: "ready", song, playbackToken });
    console.log(
      `[smartQueueService] resolved "${track.recommendation.title}" in ${Date.now() - resolveStart}ms`,
    );
    void tryFillRNTPQueue();
  } catch (error) {
    // Stale (e.g. resolveStream cancelled by the switch): exit silently
    // without marking the new session's track failed or chaining more work.
    if (generation !== radioGeneration) return;
    console.error("[smartQueueService] processBatch error:", error);
    useSmartQueueStore
      .getState()
      .updateTrackStatus(track.id, { status: "failed" });
  } finally {
    // Release only our own claim: after a switch the reset already cleared
    // these, and they may now belong to the new session's in-flight batch.
    if (generation === radioGeneration) {
      resolvingBatch.current.delete(track.id);
      isResolving.current = false;
      void processBatch();
    }
  }
}

// Single iTunes lookup, awaited by processBatch just before resolving.
// Never chains work itself — the caller drives the loop, so a failed or
// stale lookup returns here and the caller still makes progress.
async function enrichTrack(track: SmartQueueTrack) {
  if (enrichingBatch.current.has(track.id)) return;
  enrichingBatch.current.add(track.id);
  const generation = radioGeneration;
  const epoch = recommendationEpoch;

  try {
    if (useSmartQueueStore.getState().cancelledIds.has(track.id)) {
      useSmartQueueStore
        .getState()
        .updateTrackStatus(track.id, { status: "failed" });
      return;
    }

    const enrichStart = Date.now();
    const query = encodeURIComponent(
      `${track.recommendation.title} ${track.recommendation.artist}`,
    );
    // Bounded lookup: abort covers the fetch AND the body read, and the
    // timer is always cleared. An abort lands in the catch below and takes
    // the existing failure path (resolve with the raw recommendation).
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), ENRICH_TIMEOUT_MS);
    let data: any;
    try {
      const res = await fetch(
        `https://itunes.apple.com/search?term=${query}&media=music&entity=song&country=in&limit=1`,
        { signal: controller.signal },
      );
      data = await res.json();
    } finally {
      clearTimeout(timeoutId);
    }

    // Stale enrichment must not write into the new session's store, and must
    // not touch enrichingBatch (the switch cleared it; the id may already
    // belong to the new session's in-flight work). A superseded epoch must
    // not rewrite a replacement same-id entry either (the new epoch
    // re-enriches it); either write below could regress it out of "ready".
    if (generation !== radioGeneration) return;
    if (epoch !== recommendationEpoch) return;

    if (useSmartQueueStore.getState().cancelledIds.has(track.id)) {
      useSmartQueueStore
        .getState()
        .updateTrackStatus(track.id, { status: "failed" });
      return;
    }

    let enrichedTrack: CleanedSearchResult | null = null;
    const item = data.results?.[0];

    if (
      item &&
      isSoftTrackMatch(
        track.recommendation.title,
        track.recommendation.artist,
        item.trackName,
        item.artistName,
      )
    ) {
      const enrichedArtwork = item.artworkUrl100
        ? (upgradeArtwork(item.artworkUrl100) ?? null)
        : null;

      enrichedTrack = {
        id: item.trackId.toString(),
        title: item.trackName,
        artist: item.artistName,
        album: item.collectionName || "",
        artwork: enrichedArtwork || undefined,
        preview: item.previewUrl || "",
        duration: formatDuration(item.trackTimeMillis),
        durationSec:
          item.trackTimeMillis > 0
            ? Math.round(item.trackTimeMillis / 1000)
            : undefined,
        year: extractYear(item.releaseDate),
        genre: item.primaryGenreName || "",
        type: "song",
      };
    }

    useSmartQueueStore.getState().updateTrackStatus(track.id, {
      enrichedTrack,
      status: "resolving",
    });
    console.log(
      `[smartQueueService] enriched "${track.recommendation.title}" in ${Date.now() - enrichStart}ms`,
    );
  } catch (error) {
    // Stale (fetch failed only because the session moved on): exit silently
    // without updating the new store. The caller still chains its own loop.
    if (generation !== radioGeneration) return;
    // Superseded by a re-seed/reset likewise: the replacement entry belongs
    // to the new epoch, which re-enriches it on its own.
    if (epoch !== recommendationEpoch) return;
    console.error("[smartQueueService] enrichTrack error:", error);
    if (!useSmartQueueStore.getState().cancelledIds.has(track.id)) {
      useSmartQueueStore.getState().updateTrackStatus(track.id, {
        status: "resolving",
        enrichedTrack: null,
      });
    } else {
      useSmartQueueStore
        .getState()
        .updateTrackStatus(track.id, { status: "failed" });
    }
  }
}

async function appendRecommendations(limit = DEFAULT_RECOMMENDATION_LIMIT) {
  if (isFetchingRecommendations.current) return;

  isFetchingRecommendations.current = true;
  const generation = radioGeneration;
  const epoch = recommendationEpoch;

  try {
    const recs = await getRecommendations({
      limit,
      seedSongId: radioAnchorSongId ?? undefined,
    });
    if (generation !== radioGeneration) return;
    if (epoch !== recommendationEpoch) return;
    if (recs.length === 0) return;

    const appendedTracks = useSmartQueueStore
      .getState()
      .appendRecommendations(recs);
    // Lazy enrichment no longer kicks the loop itself — start it here so the
    // new tracks enrich + resolve in queue order.
    if (appendedTracks.length > 0) void processBatch();
  } catch (error) {
    console.error("[smartQueueService] appendRecommendations error:", error);
  } finally {
    // Only release our own claim: after a switch the reset already cleared
    // this flag, and it may belong to the new session's in-flight fetch —
    // likewise a re-seed supersedes this fetch and owns the flag now.
    if (generation === radioGeneration && epoch === recommendationEpoch) {
      isFetchingRecommendations.current = false;
    }
  }
}

export async function ensureSmartQueueWindow() {
  if (usePlaybackStore.getState().queueType !== "radio") return;

  const storeState = useSmartQueueStore.getState();
  if (!storeState.isActive) return;

  try {
    const queue = await TrackPlayer.getQueue();
    const activeIndex = await TrackPlayer.getActiveMediaItemIndex();
    const remainingNativeTracks = getRemainingNativeTracks(
      queue.length,
      activeIndex,
    );

    const smartQueueLength = getSmartQueueWindowLength(storeState.tracks);
    const preparedQueueWindow = remainingNativeTracks + smartQueueLength;

    if (
      remainingNativeTracks >= MIN_NATIVE_QUEUE_AHEAD &&
      preparedQueueWindow >= MIN_PREPARED_QUEUE_WINDOW
    ) {
      return;
    }

    if (preparedQueueWindow >= MIN_PREPARED_QUEUE_WINDOW) return;

    await appendRecommendations();
  } catch (error) {
    console.error("[smartQueueService] ensureSmartQueueWindow error:", error);
  }
}

export async function handleSmartQueueMediaTransition() {
  if (usePlaybackStore.getState().queueType !== "radio") return;
  if (isHandlingTransition.current) return;

  isHandlingTransition.current = true;
  const generation = radioGeneration;

  try {
    await tryFillRNTPQueue();
    void processBatch();
    void ensureSmartQueueWindow();
  } finally {
    // Only release our own claim (see processBatch): a stale transition must
    // not unlock the new session's in-flight transition handling.
    if (generation === radioGeneration) {
      isHandlingTransition.current = false;
    }
  }
}

/**
 * Re-seed radio after the user queued something by hand mid-radio: the manual
 * pick signals an intent change, so drop every uncommitted store track and
 * fetch fresh recommendations (the taste signal becomes a top-weighted seed).
 * Debounced (trailing) so several quick adds trigger a single re-seed.
 * Already-committed native queue items are never touched.
 */
export function reseedRadioForIntentChange(
  signal: Promise<unknown>,
  signalType: TasteSignalType,
): void {
  if (usePlaybackStore.getState().queueType !== "radio") return;
  if (!useSmartQueueStore.getState().isActive) return;
  pendingReseedSignals.push(signal);
  pendingReseedSignalType = signalType;
  if (reseedTimer) clearTimeout(reseedTimer);
  reseedTimer = setTimeout(() => {
    reseedTimer = null;
    void executeReseed();
  }, RESEED_DEBOUNCE_MS);
}

async function executeReseed(): Promise<void> {
  const signals = pendingReseedSignals;
  pendingReseedSignals = [];
  const signalType = pendingReseedSignalType;
  const generation = radioGeneration;
  const epoch = recommendationEpoch;
  // Let the backend see the taste signal(s) before re-seeding, with a cap.
  await Promise.race([
    Promise.all(signals),
    new Promise((resolve) => setTimeout(resolve, TASTE_SIGNAL_WAIT_MS)),
  ]).catch(() => {});
  if (generation !== radioGeneration || epoch !== recommendationEpoch) return;
  if (usePlaybackStore.getState().queueType !== "radio") return;
  const store = useSmartQueueStore.getState();
  if (!store.isActive) return;
  // Supersede any in-flight fetch (its seeds predate the signal) and take
  // its flag, so our own fetch below is never skipped as a duplicate.
  // The committed radio tail is stale from here: tryFill drops it once
  // fresh tracks are ready to take its place (never before).
  recommendationEpoch += 1;
  isFetchingRecommendations.current = false;
  trimStaleRadioTail = true;
  const dropped = store.tracks.length;
  // Dropped ids must be enrichable again if the refetch returns them:
  // enrichTrack skips ids already in its batch set, which otherwise only
  // resetRuntime clears. (resolvingBatch needs none of this — processBatch's
  // finally deletes its own id.)
  for (const track of store.tracks) {
    enrichingBatch.current.delete(track.id);
  }
  store.dropUncommittedTracks();
  console.log(
    `[smartQueueService] reseed: dropped ${dropped} uncommitted (${signalType})`,
  );
  await appendRecommendations();
  // appendRecommendations already kicked the loop when it added tracks; this
  // covers the empty-refetch case so a reseed never leaves the loop idle.
  void processBatch();
}

export async function startSmartQueueRadio(
  limit = DEFAULT_RECOMMENDATION_LIMIT,
  seedSongId?: string,
) {
  resetRuntime();
  // Set AFTER the reset above, which clears it.
  radioAnchorSongId = seedSongId ?? null;
  usePlaybackStore.getState().setQueueType("radio");
  const generation = radioGeneration;

  const recs = await getRecommendations({
    limit,
    seedSongId: radioAnchorSongId ?? undefined,
  });
  if (generation !== radioGeneration) {
    // A server switch reset the session mid-fetch: drop the stale result.
    // The switch already performed the reset; touching global state here
    // could clobber a newer session.
    return;
  }
  if (recs.length === 0) return;

  useSmartQueueStore.getState().initSmartQueue(recs);
  // Lazy enrichment no longer kicks the loop itself — start it here so the
  // first load enriches + resolves in queue order.
  void processBatch();
}

export async function ensureSmartQueueActive() {
  usePlaybackStore.getState().setQueueType("radio");

  if (useSmartQueueStore.getState().isActive) {
    await ensureSmartQueueWindow();
    return;
  }

  // Retry keeps the session's anchor (a previous start may have set one and
  // then starved on an empty fetch); startSmartQueueRadio resets first, so
  // the anchor must ride along as its seed.
  await startSmartQueueRadio(
    DEFAULT_RECOMMENDATION_LIMIT,
    radioAnchorSongId ?? undefined,
  );
}

export function resetSmartQueueRadio() {
  resetRuntime();
  useSmartQueueStore.getState().reset();
}
