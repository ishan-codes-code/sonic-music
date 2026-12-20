import { useEffect } from "react";
import TrackPlayer, { Event } from "@rntp/player";
import { handleListQueueMediaTransition } from "../services/listQueueService";

/**
 * List/playlist continue-into-radio transitions. Mounted globally next to
 * useSmartQueue: arms the handoff radio when a list is nearly finished and
 * flips to radio once its last song is current. The headless service calls
 * the same handler so backgrounded playback hands off too.
 */
export function useListQueue() {
  useEffect(() => {
    const sub = TrackPlayer.addEventListener(Event.MediaItemTransition, () => {
      void handleListQueueMediaTransition();
    });

    return () => {
      sub.remove();
    };
  }, []);
}
