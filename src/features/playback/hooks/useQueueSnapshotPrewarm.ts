import { useEffect } from "react";
import { InteractionManager } from "react-native";
import TrackPlayer from "@rntp/player";
import { usePlaybackStore } from "../store/usePlaybackStore";
import { setCachedQueueSnapshot } from "../utils/queueSnapshotCache";

/**
 * Keeps the queue-drawer snapshot cache warm from the player screen: one
 * idle native read on mount and after every queue change or track
 * transition, so opening the drawer usually paints seeded rows instead of
 * the skeleton. Idle-only (waits out the player entrance and any sheet
 * animation), never on the open path; rapid queue edits cancel the pending
 * task so only the last one reads. Session reset still clears the cache
 * via stop() — this hook only ever writes fresh snapshots.
 */
export function useQueueSnapshotPrewarm(): void {
  const queueRevision = usePlaybackStore((s) => s.queueRevision);
  const activeSongId = usePlaybackStore((s) => s.currentSong?.id);

  useEffect(() => {
    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      if (cancelled) return;
      void (async () => {
        try {
          const [queue, rawIndex] = await Promise.all([
            TrackPlayer.getQueue(),
            TrackPlayer.getActiveMediaItemIndex(),
          ]);
          if (!cancelled) {
            setCachedQueueSnapshot({ queue, activeIndex: rawIndex ?? 0 });
          }
        } catch {
          // Best-effort seed: the drawer fetches for itself when opened.
        }
      })();
    });
    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [queueRevision, activeSongId]);
}
