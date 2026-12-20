import { useEffect, useRef } from "react";
import { InteractionManager } from "react-native";
import TrackPlayer from "@rntp/player";
import {
  extractArtworkColors,
  getCachedArtworkColors,
} from "@/features/artwork-colors";
import { usePlaybackStore } from "../store/usePlaybackStore";
import {
  getCachedQueueSnapshot,
  patchCachedSnapshotIndex,
  resolveWarmIndex,
  setCachedQueueSnapshot,
  warmNeighborIndexes,
} from "../utils/queueSnapshotCache";
import type { DrawerQueueItem } from "../utils/queueDrawerHelpers";
import { songArtworkUri } from "../utils/songArtworkUri";

// In-flight extractions: skipped while pending, deleted on settle. Completed
// results live in the service cache, which is the other half of the
// idempotency check — so a URL is never extracted twice at once, and a
// warmed URL is never re-extracted.
const inFlight = new Set<string>();

/**
 * Keeps neighbor artwork colors warm: on every track change or queue
 * rebuild, extracts (into the shared cache) the previous item and the next
 * two queue items, so the player and miniplayer recolor in step with the
 * swap instead of after extraction. Works with the player closed: when the
 * snapshot cache is missing or the queue revision moved on, it takes one
 * idle native read (written back through the shared snapshot cache) instead
 * of trusting a stale seed. Idle-only with cancellation, mirroring the
 * queue snapshot prewarm; nothing here runs on the hot path.
 */
export function useColorPrewarm(): void {
  const queueRevision = usePlaybackStore((s) => s.queueRevision);
  const activeIndex = usePlaybackStore((s) => s.activeIndex);
  // Revision our last native read observed. The snapshot is trusted only
  // when it matches: any queue mutation bumps the revision, and any write
  // at the current revision is fresh by construction.
  const readRevisionRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      if (cancelled) return;
      void (async () => {
        try {
          let queue: DrawerQueueItem[];
          let snapIndex: number;
          const snapshot = getCachedQueueSnapshot();
          if (snapshot && readRevisionRef.current === queueRevision) {
            ({ queue } = snapshot);
            // The cached index can lag the store (skips publish the
            // transition without touching the cache): the store's live
            // index wins, patched back so later readers see it too. No
            // native read. Fresh reads below are already live, so only
            // cached seeds reconcile.
            const storeIndex = usePlaybackStore.getState().activeIndex;
            snapIndex = resolveWarmIndex(snapshot.activeIndex, storeIndex);
            if (snapIndex !== snapshot.activeIndex) {
              patchCachedSnapshotIndex(snapIndex);
            }
          } else {
            const [liveQueue, rawIndex] = await Promise.all([
              TrackPlayer.getQueue(),
              TrackPlayer.getActiveMediaItemIndex(),
            ]);
            if (cancelled) return;
            queue = liveQueue;
            snapIndex = rawIndex ?? 0;
            readRevisionRef.current = queueRevision;
            setCachedQueueSnapshot({ queue, activeIndex: snapIndex });
          }
          if (cancelled) return;
          const { trackMap } = usePlaybackStore.getState();
          for (const i of warmNeighborIndexes(snapIndex, queue.length)) {
            const item = queue[i];
            if (!item?.mediaId) continue;
            // Songs come from the track map (same refs the player renders);
            // snapshot items carry no song payload beyond the media id.
            const url = songArtworkUri(trackMap[item.mediaId]?.song);
            if (!url || inFlight.has(url) || getCachedArtworkColors(url)) {
              continue;
            }
            inFlight.add(url);
            void extractArtworkColors(url).finally(() => {
              inFlight.delete(url);
            });
          }
        } catch {
          // Best-effort warm: colors extract on demand when this misses.
        }
      })();
    });
    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [queueRevision, activeIndex]);
}
