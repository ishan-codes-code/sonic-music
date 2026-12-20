import TrackPlayer from "@rntp/player";
import { usePlaybackStore } from "../store/usePlaybackStore";
import {
  getActivePlaylistRun,
  isPlaylistRunCurrent,
  isPlaylistRunJoinable,
  setPlaylistPlayOrder,
  topUpActivePlaylistResolveWindow,
  withPlaylistInsertChain,
  type PlaylistRun,
} from "./playlistPendingService";
import {
  classifyPlayOrderItems,
  isManualSource,
  mirrorPlayOrder,
  resolvePlaylistIndices,
  type PlayOrderItem,
  type PlayOrderPlan,
} from "../utils/playOrder";
import { setCachedQueueSnapshot } from "../utils/queueSnapshotCache";
import { runWithQueueOpLock } from "./queueLock";
import type { PlaybackTrack } from "../types";

// ── Play order: live-queue snapshot for the shuffle planners ────────
// Song identity mirrors the drawer's live lookup (mediaId, then the attached
// song id); manuals are playNext/addToQueue picks by trackMap source. Songs
// the run never listed (appended outside the playlist, or manual picks under
// unique ids) classify as manual through classifyPlayOrderItems, so they
// stay put instead of joining a permutation they have no slot in.
export function liveQueueSongIds(queue: readonly PlaybackTrack[]): (string | null)[] {
  return queue.map((item) => item.mediaId ?? item.song?.id ?? null);
}

export function classifyLiveQueue(
  queue: readonly PlaybackTrack[],
  trackMap: Record<string, PlaybackTrack>,
  songIds: readonly string[],
): PlayOrderItem[] {
  const manualFlags = queue.map((item) => {
    const source = item.mediaId ? trackMap[item.mediaId]?.source : undefined;
    return isManualSource(source);
  });
  return classifyPlayOrderItems(liveQueueSongIds(queue), manualFlags, songIds);
}

// ── Play order: apply a reorder plan to the live native queue ───────
// Shared core for shuffle toggles and tap reshuffles. Holds the queue-op
// lock AND the run's insert chain (strictly in that order — entry pipelines
// take the insert chain only, manual ops the queue lock only — so no cycle),
// re-reads the live queue inside both, plans from that snapshot, and applies
// moveMediaItem steps only. The active item is never selected (its index may
// shift as other items move around it); a superseding play/stop/switch aborts
// via the per-move currency check before any step can land in a replaced
// queue. A null plan (shuffle flipped back while queued) bails silently. An
// empty native queue republishes the run's order with no moves when the
// caller passes an empty-queue plan (toggles).
export async function applyPlaylistReorder<S, T>(
  run: PlaylistRun<S, T>,
  plan: (
    items: PlayOrderItem[],
    activeIndex: number,
    playOrder: readonly number[],
  ) => PlayOrderPlan | null,
  label: string,
  emptyQueuePlan?: () => number[] | null,
): Promise<void> {
  await applyQueueReorder(
    playlistRunAdapter(run),
    "playlist",
    plan,
    label,
    emptyQueuePlan,
  );
}

/**
 * The reorder surface a play-order run exposes: playlist runs adapt here,
 * list runs in listQueueService. Getters read the live run (orders are
 * replaced, never mutated, so snapshots would go stale).
 */
export interface QueueReorderRun {
  getSongIds: () => readonly string[];
  getPlayOrder: () => readonly number[];
  isCurrent: () => boolean;
  isJoinable: () => boolean;
  setPlayOrder: (next: readonly number[]) => boolean;
  withChain: (op: () => Promise<void>) => Promise<boolean>;
}

function playlistRunAdapter<S, T>(run: PlaylistRun<S, T>): QueueReorderRun {
  return {
    getSongIds: () => run.songIds,
    getPlayOrder: () => run.playOrder,
    isCurrent: () => isPlaylistRunCurrent(run),
    isJoinable: () => isPlaylistRunJoinable(run),
    setPlayOrder: (next) => setPlaylistPlayOrder(run, next),
    withChain: (op) => withPlaylistInsertChain(run, op),
  };
}

/**
 * Generic move-only reorder shared by playlist and list mode (see the
 * shared-core comment on applyPlaylistReorder). Behaviour is identical for
 * both: only the run adapter and the expected queue type differ.
 */
export async function applyQueueReorder(
  run: QueueReorderRun,
  expectedQueueType: "playlist" | "list",
  plan: (
    items: PlayOrderItem[],
    activeIndex: number,
    playOrder: readonly number[],
  ) => PlayOrderPlan | null,
  label: string,
  emptyQueuePlan?: () => number[] | null,
): Promise<void> {
  await runWithQueueOpLock(async () => {
    await run.withChain(async () => {
      const queue = (await TrackPlayer.getQueue()) as PlaybackTrack[];
      const activeIndex = await TrackPlayer.getActiveMediaItemIndex();
      if (!run.isCurrent()) return;
      if (
        queue.length === 0 ||
        activeIndex === null ||
        activeIndex === undefined
      ) {
        // Empty native queue on a joinable run (toggled before anything
        // resolved, or everything removed): no moves possible, but the
        // run's order still follows the setting so pending inserts and
        // background picks resolve in the order asked for. Only callers
        // passing an empty-queue plan (toggles) republish here; anything
        // else bails silently, as before.
        if (
          queue.length === 0 &&
          emptyQueuePlan &&
          run.isJoinable() &&
          usePlaybackStore.getState().queueType === expectedQueueType
        ) {
          let next: number[] | null;
          try {
            next = emptyQueuePlan();
          } catch (error) {
            console.warn(
              `[usePlayer] ${label}: cannot plan empty-queue order:`,
              error,
            );
            return;
          }
          if (next && !run.setPlayOrder(next)) {
            console.warn(`[usePlayer] ${label}: rejected empty-queue order`);
          }
        }
        return;
      }
      const store = usePlaybackStore.getState();
      if (store.queueType !== expectedQueueType) return;
      const items = classifyLiveQueue(queue, store.trackMap, run.getSongIds());
      let reorder: PlayOrderPlan | null;
      try {
        reorder = plan(items, activeIndex, run.getPlayOrder());
      } catch (error) {
        console.warn(`[usePlayer] ${label}: cannot plan reorder:`, error);
        return;
      }
      if (!reorder) return;
      for (const move of reorder.moves) {
        if (!run.isCurrent()) return;
        await TrackPlayer.moveMediaItem(move.from, move.to);
      }
      // Always mirrored (even with no moves): a no-op toggle still heals any
      // slot drift by re-deriving live slots from the live queue.
      run.setPlayOrder(reorder.playOrder);
      if (!run.isCurrent()) return;
      // Publish the new live queue and index together: iOS emits no
      // transition for reorders (Android may), so skip availability, the
      // drawer seed, and the list follow from here, not from an event.
      let liveActive: number | null = null;
      try {
        const [freshQueue, rawActive] = await Promise.all([
          TrackPlayer.getQueue(),
          TrackPlayer.getActiveMediaItemIndex(),
        ]);
        if (typeof rawActive === "number") {
          liveActive = rawActive;
          store.setActiveIndex(rawActive);
          setCachedQueueSnapshot({
            queue: freshQueue,
            activeIndex: rawActive,
          });
        }
      } catch {
        // Best-effort: the drawer re-reads the live queue on open.
      }
      // A track sleep timer targets an absolute index, and moves across the
      // active item (toggle-off reordering earlier songs before it) shift
      // which item that index points at — re-arm on the settled current
      // item. Time timers are unaffected. The timer type reads fresh: the
      // trigger event may have cleared it mid-reorder.
      if (usePlaybackStore.getState().sleepTimer?.type === "track") {
        try {
          TrackPlayer.sleepAfterMediaItemAtIndex(
            liveActive === null ? undefined : liveActive,
          );
        } catch (error) {
          console.warn(
            `[usePlayer] ${label}: failed to re-arm track sleep timer:`,
            error,
          );
        }
      }
      store.notifyQueueUpdate();
    });
  });
}

// -- Drawer move: re-mirror the run order from the live queue ---
// Moved from PlayerQueueDrawer (which now imports it): after a drawer
// move/skip, the live playlist items occupy their new order; refill the
// run's live slots with it so pending inserts keep their places.
export async function syncPlaylistPlayOrderAfterDrawerMove(): Promise<void> {
  await syncQueuePlayOrderAfterDrawerMove("playlist", () => {
    const run = getActivePlaylistRun();
    if (!run) return null;
    return playlistRunAdapter(run);
  });
  // The drawer skip changed the current song: re-aim the resolve window.
  topUpActivePlaylistResolveWindow();
}

/**
 * Generic drawer-move sync shared by playlist and list mode: each caller
 * passes its queue type plus a getter for its active run adapter, and only
 * the active mode reads the native queue. No-op unless the run is joinable.
 */
export async function syncQueuePlayOrderAfterDrawerMove(
  expectedQueueType: "playlist" | "list",
  getRun: () => QueueReorderRun | null,
): Promise<void> {
  if (usePlaybackStore.getState().queueType !== expectedQueueType) return;
  const run = getRun();
  if (!run || !run.isJoinable() || run.getSongIds().length === 0) return;
  await run.withChain(async () => {
    const queue = (await TrackPlayer.getQueue()) as PlaybackTrack[];
    const liveSongIds = queue.map(
      (item) => item.mediaId ?? item.song?.id ?? null,
    );
    const { trackMap } = usePlaybackStore.getState();
    const resolved = resolvePlaylistIndices(liveSongIds, run.getSongIds());
    const livePlaylistIndices: number[] = [];
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      const source = item.mediaId ? trackMap[item.mediaId]?.source : undefined;
      if (isManualSource(source)) continue;
      const playlistIndex = resolved[i];
      if (playlistIndex === null || playlistIndex === undefined) continue;
      livePlaylistIndices.push(playlistIndex);
    }
    try {
      run.setPlayOrder(
        mirrorPlayOrder(run.getPlayOrder(), livePlaylistIndices),
      );
    } catch (error) {
      console.warn("[playlistReorder] play-order sync failed:", error);
    }
  });
}
