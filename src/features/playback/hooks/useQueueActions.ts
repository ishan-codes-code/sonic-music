import TrackPlayer from "@rntp/player";
import { useCallback } from "react";
import { resolveStream } from "../api/playbackApi";
import { sendTasteSignal } from "../api/recommendationApi";
import { reseedRadioForIntentChange } from "../services/smartQueueService";
import { usePlaybackStore } from "../store/usePlaybackStore";
import { createPlaybackTrack } from "../utils/playbackHelpers";
import {
  currentPlayOpId,
  manualTicketTail,
  nextManualMediaId,
  withQueueLock,
} from "../services/queueLock";
import { isManualSource } from "../utils/playOrder";
import { isJobPollingCancelled } from "../services/pollingResolver";
import { toastImperative } from "@/features/Toast/utils/toastSingleton";
import type { PlaySongDto, PlaybackTrack, TrackSource } from "../types";

// ── Manual queue actions: Play Next / Add to Queue / removals ──────
// Split from usePlayer (move only): resolves stay parallel outside the
// queue lock; inserts serialize through queueLock in tap order.

export function useQueueActions(deps: {
  ensureSetup: () => Promise<boolean>;
  tryRebuild: (rebuild: () => Promise<void>) => Promise<void>;
  ensureNativeQueue: (
    rebuild: () => Promise<void>,
    isCurrent: () => boolean,
  ) => Promise<boolean>;
}) {
  const { ensureSetup, tryRebuild, ensureNativeQueue } = deps;

  // ── Helper: Resolve & Create Track ──────────────────────────────
  // Both callers are manual ops (Play Next / Add to Queue): their copies
  // carry unique media ids so they never share a trackMap entry with a
  // playlist copy of the same song. Any other source keeps the song id.
  const resolveAndCreateTrack = useCallback(
    async (payload: PlaySongDto, source?: TrackSource) => {
      const store = usePlaybackStore.getState();
      const { song, playbackToken } = await resolveStream(payload);
      const track = await createPlaybackTrack(song, playbackToken, {
        isManualAdd: true,
        source,
        mediaId: isManualSource(source)
          ? nextManualMediaId(song.id)
          : undefined,
      });
      store.addTrackToMap(track);
      return { song, track };
    },
    [],
  );


  // ── Helper: addToQueue insert index ──────────────────────────────
  // First index AFTER the contiguous manual block following the current
  // song, so the new item lands below earlier manual adds but above
  // radio/playlist items. Falls back to currentIndex + 1 when no manual
  // block exists. Sources come from trackMap (native items lose custom
  // props). Reads the live queue, live active index, and live trackMap at
  // call time — call it after the resolve finishes, inside the queue lock.
  const findAddToQueueInsertIndex = useCallback(async (): Promise<number> => {
    const queue = await TrackPlayer.getQueue();
    const currentIndex = (await TrackPlayer.getActiveMediaItemIndex()) ?? -1;
    const { trackMap } = usePlaybackStore.getState();

    let index = currentIndex + 1;
    for (let i = currentIndex + 1; i < queue.length; i++) {
      const mediaId = queue[i].mediaId;
      const source = mediaId ? trackMap[mediaId]?.source : undefined;
      if (source !== "playNext" && source !== "addToQueue") break;
      index = i + 1;
    }
    return index;
  }, []);


  // Play Next — drop immediately after current song
  const playNext = useCallback(
    async (payload: PlaySongDto, source: TrackSource = "playNext") => {
      const store = usePlaybackStore.getState();
      // No bump — only play()/playPlaylist()/stop() own the op id. A newer
      // op aborts our retry loop instead of running it stale.
      const opId = currentPlayOpId();
      const isCurrent = () => currentPlayOpId() === opId;
      try {
        const ok = await ensureSetup();
        if (!ok) {
          store.setError("Player setup failed");
          return;
        }
        if (!isCurrent()) return;

        // Ticket before the resolve (resolves stay parallel): the insert
        // below awaits the previous ticket so taps land in tap order. The
        // published tail depends on the previous ticket AND this op's own
        // completion, so a failed op releasing early still waits behind
        // unresolved earlier tickets instead of letting later taps bypass
        // them. Neither promise ever rejects, so the chain can't wedge.
        const prevTicket = manualTicketTail.current;
        let releaseTicket: () => void = () => undefined;
        const ownTicket = new Promise<void>((resolve) => {
          releaseTicket = resolve;
        });
        manualTicketTail.current = prevTicket.then(() => ownTicket);

        // A failed resolve releases its ticket (rethrowing to the handler
        // below) so it never blocks later taps.
        const { song, track } = await resolveAndCreateTrack(
          payload,
          source,
        ).catch((error) => {
          releaseTicket();
          throw error;
        });

        // Re-reads the live index so the retry (after a recreate the queue
        // is empty) degrades to add + play by itself. Serialized with other
        // manual inserts so quick taps land in tap order (newest first).
        const loadNext = async () => {
          await withQueueLock(async () => {
            if (!isCurrent()) return;
            const currentIndex = await TrackPlayer.getActiveMediaItemIndex();
            if (currentIndex === null || currentIndex === undefined) {
              await TrackPlayer.addMediaItem(track as any);
              await TrackPlayer.play();
            } else {
              await TrackPlayer.insertMediaItem(currentIndex + 1, track as any);
            }
          });
        };

        await prevTicket;
        try {
          await tryRebuild(loadNext);
          if (!isCurrent()) return;
          if (!(await ensureNativeQueue(loadNext, isCurrent))) {
            console.warn(
              "[usePlayer] playNext: native queue still empty after recreate retries",
            );
            store.setError(
              "Couldn't start playback. Tap the song to try again.",
            );
            return;
          }
        } finally {
          releaseTicket();
        }
        toastImperative.show({
          type: "info",
          text1: "Playing next...",
        });
        store.notifyQueueUpdate();
        // Manual intent only: other sources (if any) never seed the radio.
        if (source === "playNext") {
          const signal = sendTasteSignal(song.id, "play_next");
          reseedRadioForIntentChange(signal, "play_next");
        }
      } catch (error: any) {
        if (isJobPollingCancelled(error)) return;
        console.error("[usePlayer] playNext error:", error);
        store.setError(error?.message ?? "Failed to play next");
      }
    },
    [
      ensureSetup,
      ensureNativeQueue,
      resolveAndCreateTrack,
      tryRebuild,
      withQueueLock,
    ],
  );

  // Add to Queue — insert after the manual block (FIFO among manual adds),
  // above radio/playlist items, on every queue type
  const addToQueue = useCallback(
    async (payload: PlaySongDto, source: TrackSource = "addToQueue") => {
      const store = usePlaybackStore.getState();
      // No bump — only play()/playPlaylist()/stop() own the op id. A newer
      // op aborts our retry loop instead of running it stale.
      const opId = currentPlayOpId();
      const isCurrent = () => currentPlayOpId() === opId;
      try {
        const ok = await ensureSetup();
        if (!ok) {
          store.setError("Player setup failed");
          return;
        }
        if (!isCurrent()) return;

        // Ticket before the resolve (resolves stay parallel): the insert
        // below awaits the previous ticket so taps land in tap order. The
        // published tail depends on the previous ticket AND this op's own
        // completion, so a failed op releasing early still waits behind
        // unresolved earlier tickets instead of letting later taps bypass
        // them. Neither promise ever rejects, so the chain can't wedge.
        const prevTicket = manualTicketTail.current;
        let releaseTicket: () => void = () => undefined;
        const ownTicket = new Promise<void>((resolve) => {
          releaseTicket = resolve;
        });
        manualTicketTail.current = prevTicket.then(() => ownTicket);

        // A failed resolve releases its ticket (rethrowing to the handler
        // below) so it never blocks later taps.
        const { song, track } = await resolveAndCreateTrack(
          payload,
          source,
        ).catch((error) => {
          releaseTicket();
          throw error;
        });

        // Index is computed live, after the resolve, inside the queue lock,
        // so quick taps queue up in tap order instead of colliding.
        const loadAppend = async () => {
          await withQueueLock(async () => {
            if (!isCurrent()) return;
            const index = await findAddToQueueInsertIndex();
            const queue = await TrackPlayer.getQueue();
            if (index >= queue.length) {
              await TrackPlayer.addMediaItem(track as any);
            } else {
              await TrackPlayer.insertMediaItem(index, track as any);
            }

            const after = await TrackPlayer.getQueue();
            if (after.length === 1) {
              // Was empty, start playing
              await TrackPlayer.play();
            }
          });
        };

        await prevTicket;
        try {
          await tryRebuild(loadAppend);
          if (!isCurrent()) return;
          if (!(await ensureNativeQueue(loadAppend, isCurrent))) {
            console.warn(
              "[usePlayer] addToQueue: native queue still empty after recreate retries",
            );
            store.setError(
              "Couldn't start playback. Tap the song to try again.",
            );
            return;
          }
        } finally {
          releaseTicket();
        }
        toastImperative.show({
          type: "info",
          text1: "Added to queue",
        });
        store.notifyQueueUpdate();
        // Manual intent only: other sources (if any) never seed the radio.
        if (source === "addToQueue") {
          const signal = sendTasteSignal(song.id, "manual_queue");
          reseedRadioForIntentChange(signal, "manual_queue");
        }
      } catch (error: any) {
        if (isJobPollingCancelled(error)) return;
        console.error("[usePlayer] addToQueue error:", error);
        store.setError(error?.message ?? "Failed to add to queue");
      }
    },
    [
      ensureSetup,
      ensureNativeQueue,
      findAddToQueueInsertIndex,
      resolveAndCreateTrack,
      tryRebuild,
      withQueueLock,
    ],
  );

  // ── Queue: Remove from Queue ──────────────────────────────────
  const removeFromQueue = useCallback(async (index: number) => {
    try {
      const queue = await TrackPlayer.getQueue();
      if (index < 0 || index >= queue.length) return;

      await TrackPlayer.removeMediaItem(index);
      usePlaybackStore.getState().notifyQueueUpdate();
    } catch (error) {
      console.error("[usePlayer] removeFromQueue error:", error);
    }
  }, []);

  // ── Queue: Remove by Song Id ──────────────────────────────────
  // Identity-based removal so playlist edits (which shift positions) can sync
  // the native queue without trusting a stale index. Reads the live queue at
  // call time. Never removes the active item — dropping what is playing would
  // stop/break playback. Manual picks carry unique media ids, so they never
  // match: only the playlist copy goes.
  const removeFromQueueBySongId = useCallback(
    async (songId: string) => {
      try {
        const queue = await TrackPlayer.getQueue();
        const activeIndex = await TrackPlayer.getActiveMediaItemIndex();
        const index = queue.findIndex(
          (t) =>
            (t as PlaybackTrack).mediaId === songId ||
            (t as PlaybackTrack).song?.id === songId,
        );
        if (index === -1) return;
        if (
          activeIndex !== null &&
          activeIndex !== undefined &&
          index === activeIndex
        )
          return;
        await removeFromQueue(index);
      } catch (error) {
        console.error("[usePlayer] removeFromQueueBySongId error:", error);
      }
    },
    [removeFromQueue],
  );

  return { playNext, addToQueue, removeFromQueue, removeFromQueueBySongId };
}
