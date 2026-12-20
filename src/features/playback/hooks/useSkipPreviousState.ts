import { useEffect, useState } from "react";
import TrackPlayer from "@rntp/player";
import { usePlaybackStore } from "../store/usePlaybackStore";
import {
  getSkipPreviousState,
  type SkipPreviousState,
} from "../utils/skipAvailability";

/**
 * Live previous-track availability for the miniplayer swipe. Mirrors
 * useSkipNextState: recomputes on queue revisions, active-index changes
 * (every MediaItemTransition, including between duplicate songs), song
 * identity, and repeat flips — never on progress ticks. Starts optimistic
 * (enabled) so the swipe never rubber-bands on first paint while the native
 * read is in flight.
 */
export function useSkipPreviousState(): SkipPreviousState {
  const queueRevision = usePlaybackStore((s) => s.queueRevision);
  const activeIndex = usePlaybackStore((s) => s.activeIndex);
  const activeSongId = usePlaybackStore((s) => s.currentSong?.id);
  const repeatMode = usePlaybackStore((s) => s.repeatMode);
  const [state, setState] = useState<SkipPreviousState>("enabled");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const queue = await TrackPlayer.getQueue();
        const activeIndex = await TrackPlayer.getActiveMediaItemIndex();
        if (cancelled) return;
        const next = getSkipPreviousState({
          activeIndex,
          queueLength: queue.length,
          repeatMode,
        });
        setState((prev) => (prev === next ? prev : next));
      } catch {
        // Keep the previous state when the native read fails.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [queueRevision, activeIndex, activeSongId, repeatMode]);

  return state;
}
