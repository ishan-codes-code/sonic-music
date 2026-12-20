import TrackPlayer from "@rntp/player";
import { useCallback } from "react";
import { isNativePlayerDead } from "../services/nativeSync";
import { recreatePlayer } from "../services/playerSetup";
import { RepeatManager } from "../services/repeatManager";
import { usePlaybackStore } from "../store/usePlaybackStore";

// ── Transport: pause/resume/seek/skips/repeat/sleep timer ──────────
// Split from usePlayer (move only).

export function useTransport(deps: {
  ensureSetup: () => Promise<boolean>;
}) {
  const { ensureSetup } = deps;

  const pause = useCallback(() => {
    try {
      TrackPlayer.pause();
    } catch (error) {
      console.warn("[usePlayer] pause error:", error);
    }
  }, []);

  const resume = useCallback(async () => {
    try {
      await TrackPlayer.play();
    } catch (error) {
      console.warn("[usePlayer] resume error:", error);
    }
    // Dead service: play() above was a silent no-op. Recreate and reset
    // the now-false UI to idle instead of leaving the button stuck.
    if (await isNativePlayerDead()) {
      await recreatePlayer();
      const store = usePlaybackStore.getState();
      store.clearCurrentSong();
      store.clearStream();
      store.setStatus("idle");
    }
  }, []);

  const seek = useCallback(async (seconds: number): Promise<boolean> => {
    // Commits immediately: no debug reads, no artificial settle delay —
    // tap-to-seek lyrics and the seek bar both need the new position now.
    // Returns whether the seek landed so callers can react to failure
    // (PlayerSeek only installs its post-release hold on a real seek).
    try {
      await TrackPlayer.seekTo(Math.max(0, seconds));
      return true;
    } catch (error) {
      if (__DEV__) console.warn('[player] seek failed', error);
      return false;
    }
  }, []);


  const skipToNext = useCallback(async () => {
    try {
      TrackPlayer.skipToNext();
    } catch { }
  }, []);

  const skipToPrevious = useCallback(async () => {
    try {
      TrackPlayer.skipToPrevious();
    } catch { }
  }, []);

  // ── Miniplayer swipe: Previous item, always ─────────────────────
  // skipToPrevious() restarts the current item on iOS/web past ~3s, which
  // would animate a swipe that changes nothing. The swipe needs a guaranteed
  // move, so it targets the explicit previous index instead — no play() call,
  // so a paused player stays paused. The full-player controls and lock screen
  // keep the native restart behavior above.
  const skipToPreviousItem = useCallback(async () => {
    try {
      await ensureSetup();
      const queue = await TrackPlayer.getQueue();
      if (queue.length === 0) return;
      const activeIndex = await TrackPlayer.getActiveMediaItemIndex();
      if (activeIndex == null) return;
      // Computed and dispatched with no await in between, so the live queue
      // cannot shift under the target. At the head only queue-repeat wraps
      // to the tail (same rule as getSkipPreviousState, single-item queues
      // included); anything else is a no-op — never a restart.
      const target =
        activeIndex > 0
          ? activeIndex - 1
          : usePlaybackStore.getState().repeatMode === "queue" && queue.length > 1
            ? queue.length - 1
            : -1;
      if (target < 0) return;
      await TrackPlayer.skipToIndex(target);
    } catch (e) {
      console.error("[usePlayer] skipToPreviousItem error:", e);
    }
  }, [ensureSetup]);

  const skipToIndex = useCallback(
    async (index: number) => {
      try {
        await ensureSetup();
        await TrackPlayer.skipToIndex(index);
        await TrackPlayer.play();
      } catch (e) {
        console.error("[usePlayer] skipToIndex error:", e);
      }
    },
    [ensureSetup],
  );


  const toggleRepeatMode = useCallback(async () => {
    await RepeatManager.toggleRepeatMode();
  }, []);

  const syncSleepTimer = useCallback(() => {
    const store = usePlaybackStore.getState();
    const timer = TrackPlayer.getSleepTimer?.();
    if (!timer) {
      store.setSleepTimer(null);
      return null;
    }

    if (timer.type === "mediaItem") {
      const timerData = { type: "track" as const };
      store.setSleepTimer(timerData);
      return timerData;
    }

    const currentStoreTimer = store.sleepTimer;
    let originalSeconds =
      currentStoreTimer?.type === "time"
        ? currentStoreTimer.seconds
        : undefined;

    if (!originalSeconds && timer.remainingSeconds !== undefined) {
      const standardSeconds = [300, 600, 900, 1800, 2700, 3600];
      const matched = standardSeconds.find((s) => s >= timer.remainingSeconds);
      if (matched) originalSeconds = matched;
    }

    const timerData = {
      type: "time" as const,
      seconds: originalSeconds,
      remainingSeconds: timer.remainingSeconds,
    };
    store.setSleepTimer(timerData);
    return timerData;
  }, []);

  return {
    pause,
    resume,
    seek,
    skipToNext,
    skipToPrevious,
    skipToPreviousItem,
    skipToIndex,
    toggleRepeatMode,
    syncSleepTimer,
  };
}
