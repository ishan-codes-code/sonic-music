import TrackPlayer from "@rntp/player";
import { useCallback } from "react";
import { recreatePlayer, setupPlayer } from "../services/playerSetup";
import { waitForNativeQueue } from "../services/nativeSync";
import { resolveStream } from "../api/playbackApi";
import {
  cancelSmartQueueWork,
  ensureSmartQueueActive,
  resetSmartQueueRadio,
  startSmartQueueRadio,
  trimTailForSongTap,
} from "../services/smartQueueService";
import { usePlaybackStore } from "../store/usePlaybackStore";
// Leaf store import (never the lyrics barrel): the barrel pulls in the
// lyrics components, which import this hook — that cycle must not form.
import { useLyricsViewStore } from "../../lyrics/store/useLyricsViewStore";
import { useJobStore } from "../store/useJobStore";
import type {
  PlaySongDto,
  PlaybackTrack,
} from "../types";
import { createPlaybackTrack } from "../utils/playbackHelpers";
import { freshTapTarget } from "../utils/streamHelpers";
import { cancelPlaylistResolution } from "../services/playlistPendingService";
import {
  cancelListQueueWork,
  resetListQueue,
} from "../services/listQueueService";
import {
  currentPlayOpId,
  nextPlayOpId,
  queueOpLock,
  withQueueLock,
} from "../services/queueLock";
import { clearCachedQueueSnapshot } from "../utils/queueSnapshotCache";
import { toastImperative } from "@/features/Toast/utils/toastSingleton";
import {
  cancelJobSession,
  isJobPollingCancelled,
} from "../services/pollingResolver";
import { useQueueActions } from "./useQueueActions";
import { usePlaylistPlayback } from "./usePlaylistPlayback";
import { useListPlayback } from "./useListPlayback";
import { useTransport } from "./useTransport";

// ── Playback command center (composition) ──────────────────────────
// Owns: play-mode setup helpers (ensureSetup/tryRebuild/ensureNativeQueue),
// the single-song play() flow, stop()/session reset, and composition of
// the split hooks (queue actions, playlist playback, list playback,
// transport). All
// module-level singletons (queue lock/ticket chain, manual media-id
// sequence, playlist run) live in services/queueLock.ts and
// services/playlistPendingService.ts — never per-hook copies.

export function usePlayer() {
  // Monotonic play-op id lives in services/queueLock.ts (module-level,
  // shared by every caller): play()/playPlaylist()/stop() bump it so a
  // newer op (or stop) invalidates in-flight retry loops anywhere.

  // ── Helper: Get Store ───────────────────────────────────────────
  const getStore = () => usePlaybackStore.getState();

  // ── Setup ────────────────────────────────────────────────────────
  // setupPlayer() deduplicates concurrent calls itself (module-level
  // in-flight promise in playerSetup.ts), so every caller awaits the same
  // setup instead of failing fast while another hook instance sets up.
  const ensureSetup = useCallback(async (): Promise<boolean> => {
    return await setupPlayer();
  }, []);

  // ── Helper: Swallowed loader ───────────────────────────────────
  // A loader throw counts as a dead queue, not a crash: warn and fall
  // through so the queue check / recreate flow decides. Never throws.
  const tryRebuild = useCallback(
    async (rebuild: () => Promise<void>): Promise<void> => {
      try {
        await rebuild();
      } catch (error) {
        console.warn("[usePlayer] native load failed:", error);
      }
    },
    [],
  );

  // ── Helper: Dead-player wait + recreate ──────────────────────────
  // Thin wiring around waitForNativeQueue (see nativeSync.ts): waits for
  // the queue to land before any recreate, then one rebuild per recreate.
  // isCurrent bails the waits as soon as a newer op (or stop) takes over.
  // True = the native queue is non-empty. Callers show the error + bail
  // on false.
  const ensureNativeQueue = useCallback(
    async (
      rebuild: () => Promise<void>,
      isCurrent: () => boolean,
    ): Promise<boolean> => {
      const sleep = (ms: number) =>
        new Promise<void>((resolve) => setTimeout(resolve, ms));
      return waitForNativeQueue({
        getQueueLength: async () => (await TrackPlayer.getQueue()).length,
        recreate: () => recreatePlayer(),
        rebuild: () => tryRebuild(rebuild),
        isCurrent,
        sleep,
      });
    },
    [tryRebuild],
  );

  const { playNext, addToQueue, removeFromQueue, removeFromQueueBySongId } =
    useQueueActions({ ensureSetup, tryRebuild, ensureNativeQueue });
  const {
    playPlaylist,
    skipToPlaylistIndex,
    toggleShuffle: togglePlaylistShuffle,
  } = usePlaylistPlayback({ ensureSetup, tryRebuild, ensureNativeQueue });
  const { playList, skipToListIndex, toggleListShuffle } = useListPlayback({
    ensureSetup,
    tryRebuild,
    ensureNativeQueue,
  });
  // One setting, two reorder cores: the active mode owns the reorder; with
  // no playlist or list playing both arms just flip the setting.
  const toggleShuffle = useCallback(async () => {
    if (usePlaybackStore.getState().queueType === "list") {
      await toggleListShuffle();
    } else {
      await togglePlaylistShuffle();
    }
  }, [toggleListShuffle, togglePlaylistShuffle]);
  const {
    pause,
    resume,
    seek,
    skipToNext,
    skipToPrevious,
    skipToPreviousItem,
    skipToIndex,
    toggleRepeatMode,
    syncSleepTimer,
  } = useTransport({ ensureSetup });

  // ── Core: Play ───────────────────────────────────────────────
  const play = useCallback(
    async (
      payload: PlaySongDto,
      options?: { preserveQueue?: boolean },
    ): Promise<PlaybackTrack | undefined> => {
      const store = getStore();
      const opId = nextPlayOpId();
      const isCurrent = () => currentPlayOpId() === opId;
      try {
        const optimisticSong: any = {
          id: "songId" in payload ? payload.songId : `temp_${Date.now()}`,
          trackName: "trackName" in payload ? payload.trackName : "Loading...",
          artists:
            "artistName" in payload ? [{ name: payload.artistName }] : [],
          image: "image" in payload ? payload.image : null,
          duration: "duration" in payload ? payload.duration : 0,
        };
        store.setOptimisticSong(optimisticSong);
        store.setPendingJobId("resolving");

        const shouldPreserveQueue = options?.preserveQueue ?? true;
        const isPlaylistActive =
          store.queueType === "playlist" ||
          store.playlistMeta !== null ||
          store.queueType === "list" ||
          store.listMeta !== null;
        const forceQueueReplacement = !shouldPreserveQueue || isPlaylistActive;

        if (forceQueueReplacement) {
          // Both calls: reset alone does not bump the radio generation, so
          // an in-flight handoff fetch could otherwise commit stale tracks
          // into this new play's queue.
          cancelSmartQueueWork();
          resetSmartQueueRadio();
          store.setQueueType("radio");
          store.clearPlaylistMeta();
          store.clearListMeta();
          // Stop playlist pending-track resolutions: the queue they would
          // insert into is gone, and their tracks belong to no live run.
          cancelPlaylistResolution();
          // Same for list-mode resolutions (waiting entries + run).
          cancelListQueueWork();
          resetListQueue();
          // ✅ Clear the lock too so stale ops don't run after a hard reset
          queueOpLock.current = Promise.resolve();

          try {
            await TrackPlayer.clear();
          } catch { }
        }

        const ok = await ensureSetup();
        // Superseded during setup: stay silent — the error belongs to no live op.
        if (!isCurrent()) return undefined;
        if (!ok) {
          store.setPendingJobId(null);
          store.setError("Player setup failed");
          return undefined;
        }

        if (forceQueueReplacement) {
          store.clearPlaylistMeta();
          store.clearListMeta();
        }

        const { song, playbackToken } = await resolveStream(payload, {
          onJob: (jobId) => {
            // The job itself is real (registered in the shared job store
            // for the loading indicator), but the pending-job pointer and
            // the toast belong to the current op only: a superseded play
            // must not overwrite the newer op's.
            useJobStore.getState().addJob(jobId, { payload });
            if (!isCurrent()) return;
            store.setPendingJobId(jobId);
            toastImperative.show({
              type: "info",
              text1:
                "Whoops, we don't have this one. Magically resolving the audio stream for you...",
              visibilityTime: 4000,
            });
          },
        });

        // Superseded while resolving: leave the newer op's pending job alone.
        if (!isCurrent()) return undefined;
        store.setPendingJobId(null);
        const track = await createPlaybackTrack(song, playbackToken, {
          isManualAdd: true,
        });

        // Set by loadTrack when the tapped song is already the active item:
        // assigned (not just set) on every run so a recreate retry, which
        // reloads into an empty queue, observably unsets it. resumeMediaId
        // carries the live active copy's media id for currentTrack below.
        let tappedActiveSong = false;
        let resumeMediaId: string | null = null;

        // Re-runnable: on retry after a recreate the queue is empty, so
        // the insert path degrades to setMediaItems by itself. A stale run
        // changes nothing — not even play().
        const loadTrack = async () => {
          if (forceQueueReplacement) {
            if (!isCurrent()) return;
            store.addTrackToMap(track);
            await TrackPlayer.setMediaItems([track]);
          } else {
            // Same module-level lock as manual adds: a tap racing playNext /
            // addToQueue must not compute its position against a shifting
            // queue. Retries re-acquire per attempt like the manual ops do.
            await withQueueLock(async () => {
              if (!isCurrent()) return;
              const queue = await TrackPlayer.getQueue();
              const activeIndex = await TrackPlayer.getActiveMediaItemIndex();
              const target = freshTapTarget(queue, activeIndex, song.id);
              tappedActiveSong = target.action === "resume";
              resumeMediaId =
                tappedActiveSong &&
                activeIndex !== null &&
                activeIndex !== undefined
                  ? (queue[activeIndex]?.mediaId ?? null)
                  : null;
              // Publish here, right before the native load, so retries
              // republish the entry (nothing between the resolve and this
              // load reads it).
              store.addTrackToMap(track);
              if (target.action === "set") {
                await TrackPlayer.setMediaItems([track]);
              } else if (target.action === "resume") {
                // Already playing: no insert — the play() below resumes.
              } else if (target.action === "append") {
                await TrackPlayer.insertMediaItem(queue.length, track as any);
                await TrackPlayer.skipToIndex(queue.length);
              } else {
                await TrackPlayer.insertMediaItem(target.index, track as any);
                await TrackPlayer.skipToIndex(target.index);
              }
            });
            if (!isCurrent()) return;
          }

          await TrackPlayer.play();
        };

        await tryRebuild(loadTrack);
        if (!(await ensureNativeQueue(loadTrack, isCurrent))) {
          // Stale: a newer op (or stop) owns the store — stay silent.
          if (!isCurrent()) return undefined;
          console.warn(
            "[usePlayer] play: native queue still empty after recreate retries",
          );
          store.setError("Couldn't start playback. Tap the song to try again.");
          return undefined;
        }

        // A fresh song tap starts a fresh radio: kill the old session BEFORE
        // trimming, so its in-flight work (including an in-flight re-seed
        // trim, whose claim the reset releases) cannot write into the trim
        // or the new session. Then drop the old upcoming tail (manual picks
        // stay put) and start anchored on the tapped song. Only while
        // current — a failed or superseded tap leaves the old radio
        // untouched, and two quick taps leave only the second song's radio.
        // The playlist path cleared the queue up front, so there is no tail
        // to trim; tapping the active song resumes without touching the
        // queue or the radio session.
        if (!forceQueueReplacement && !tappedActiveSong && isCurrent()) {
          await withQueueLock(async () => {
            // Re-check inside: a newer tap may have superseded us while we
            // waited for the lock.
            if (!isCurrent()) return;
            cancelSmartQueueWork();
            resetSmartQueueRadio();
            try {
              await trimTailForSongTap();
            } catch (error) {
              // The song is already playing: a failed trim must not fail
              // the tap, it just leaves the old tail behind.
              console.warn("[usePlayer] song-tap trim failed:", error);
            }
          });
        }

        if (isCurrent()) {
          // Resume path with a manual copy playing: keep ITS track (unique
          // media id) as currentTrack, not the freshly built one carrying
          // the plain song id — exact-identity highlight and transitions
          // follow currentTrack. The map reads fresh: store writes since the
          // top captured a newer state object than the one held there.
          const currentTrack =
            tappedActiveSong && resumeMediaId
              ? (usePlaybackStore.getState().trackMap[resumeMediaId] ?? track)
              : track;
          store.setCurrentSong(song, currentTrack);
          store.setDuration(song.duration);
        }
        if (isCurrent()) store.notifyQueueUpdate();
        if (isCurrent() && !tappedActiveSong) {
          if (forceQueueReplacement) {
            // No kill-block ran above on this path (the queue was cleared
            // up front instead): cancel + reset here, exactly once per
            // path. Both calls: reset alone does not bump
            // radioGeneration, so in-flight work from the old session
            // could otherwise write into the new one.
            cancelSmartQueueWork();
            resetSmartQueueRadio();
          }
          void startSmartQueueRadio(undefined, song.id);
        }
        if (isCurrent() && tappedActiveSong) {
          // Resume path: the session stays untouched — no cancel, no reset.
          // Just retry radio when it went inactive or starved; with a
          // healthy radio this only tops up the window.
          void ensureSmartQueueActive();
        }

        return track;
      } catch (error: any) {
        if (isJobPollingCancelled(error)) return undefined;
        // Superseded: no error, no toast, and the newer op's pending job id
        // stays untouched.
        if (!isCurrent()) return undefined;
        console.error("[usePlayer] play error:", error);
        store.setPendingJobId(null);
        store.setError(error?.message ?? "Failed to play song");
        toastImperative.show({
          type: "error",
          text1: error?.message ?? "Failed to magically steal the song.",
          visibilityTime: 4000,
        });
        return undefined;
      }
    },
    [ensureSetup, ensureNativeQueue, tryRebuild, withQueueLock],
  );

  const stop = useCallback(() => {
    // Invalidate in-flight play retry loops so they bail silently instead
    // of writing stale state after the reset.
    nextPlayOpId();
    // The shuffle setting outlives the session: kept until turned off or the
    // app restarts — the next playlist starts shuffled when it is on.
    const shuffleEnabled = getStore().shuffleEnabled;
    cancelPlaylistResolution();
    // Session end (logout calls stop via AuthGuard): invalidate in-flight
    // smart-queue work and clear its store (tracks, consumedIds) together
    // with the native queue, like server switch and admin reset already do.
    cancelSmartQueueWork();
    resetSmartQueueRadio();
    // Same for list mode: waiting entries and the run die with the session.
    cancelListQueueWork();
    resetListQueue();
    // Invalidate in-flight job polls (e.g. a correction resolving) AND drop
    // the job registry: without the pair a poll that completes after the
    // reset passes the worker's generation check and writes trackMap +
    // toasts into the dead session, and leftover jobs keep the loading
    // indicator alive for the next sign-in. cancelJobSession is the same
    // paired call the server-switch reset makes; idempotent.
    cancelJobSession();
    // Session-owned drawer seed dies with the native queue: a new session
    // must never paint the previous session's queue on first open.
    clearCachedQueueSnapshot();
    // Lyrics-view visibility is session state too: it must never survive
    // logout or a server switch into the next session's player.
    useLyricsViewStore.getState().setVisible(false);
    try {
      TrackPlayer.stop();
      TrackPlayer.clear();
      getStore().reset();
      if (shuffleEnabled) getStore().setShuffleEnabled(true);
    } catch { }
  }, []);

  return {
    play,
    playPlaylist,
    playList,
    playNext,
    addToQueue,
    removeFromQueue,
    removeFromQueueBySongId,
    pause,
    resume,
    seek,
    stop,
    skipToNext,
    skipToPrevious,
    skipToPreviousItem,
    skipToIndex,
    skipToPlaylistIndex,
    skipToListIndex,
    toggleShuffle,
    toggleRepeatMode,
    syncSleepTimer,
  };
}
