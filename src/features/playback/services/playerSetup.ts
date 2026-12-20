import TrackPlayer, { PlayerCommand, type PlayerConfig } from "@rntp/player";
import { BASE_URL } from "@/api/apiClient";
import { getStoredCacheSizeBytes } from "./cacheSizeStorage";

let isSetup = false;
let setupInFlight: Promise<boolean> | null = null;

// Built lazily at setup time (not module scope) so the progress-sync URL
// uses the runtime-configured server. setupPlayer() runs only after the
// ServerGuard resolves, guaranteeing BASE_URL is already pointed correctly.
// The cache size comes from the per-device Settings preference (default
// 200 MB when unset/invalid); see cacheSizeStorage.
function buildPlayerConfig(maxSizeBytes: number): PlayerConfig {
  return {
    contentType: "music",

    handleAudioBecomingNoisy: true,

    cache: {
      maxSizeBytes,
      preloading: {
        window: 2,
      },
    },

    android: {
      wakeMode: "network",

      notification: {
        channelId: "com.sonic.audio",
        channelName: "Audio Playback",
        smallIcon: "ic_notification",
      },
    },

    progressSync: {
      intervalSeconds: 30,
      http: {
        url: `${BASE_URL}/listening/progress-sync`,
        headers: {},
      },
    },
  };
}

/**
 * Tears down the native player and sets it up again with the CURRENT runtime
 * server URL. Used by the server-switch session reset (@rntp/player exposes
 * no progress-sync URL update API, so recreate is the only way to re-point
 * progress sync; headers alone are updatable via setProgressSyncToken) and
 * by the dead-player self-heal (Android killed the native service).
 * Server-switch callers must stop playback and clear the queue first; the
 * self-heal skips that because the native player is already gone.
 * A failed re-setup clears the guard so the next ensureSetup() retries.
 * On success the progress-sync header is restored (history token first,
 * access token fallback) so a self-heal recreate in a live session does not
 * post unauthenticated until the next foreground.
 *
 * Sequencing note: every @rntp/player v5 control API is synchronous `void`
 * (verified in audio.d.ts + the TurboModule spec), so destroy() dispatches
 * before setupPlayer() in call order; the await yields between the two
 * dispatches. There is no native completion handle to wait on.
 */
export async function recreatePlayer(): Promise<boolean> {
  // Serialize with any in-flight setup: the AsyncStorage read inside
  // setupPlayer() must not interleave with the destroy below.
  if (setupInFlight) {
    try {
      await setupInFlight;
    } catch {
      // setupPlayer() never rejects; belt-and-braces only.
    }
  }
  try {
    await TrackPlayer.destroy();
  } catch (error) {
    console.error("[playerSetup] Failed to destroy TrackPlayer:", error);
  }
  isSetup = false;
  setupInFlight = null;
  const ok = await setupPlayer();
  if (ok) {
    // buildPlayerConfig() resets progressSync headers to {} — restore from
    // current storage (history token first, access token fallback; cleared
    // when signed out or credential-less, e.g. the server-switch path whose
    // tokens are already cleared — a no-op on the fresh config). Read-only,
    // no network. Lazy import (hard rule 1); a failure here must not fail
    // the recreate.
    try {
      const { restoreProgressSyncToken } = await import(
        "@/features/auth/utils/historyToken"
      );
      await restoreProgressSyncToken();
    } catch (error) {
      console.warn(
        "[playerSetup] Failed to restore progress-sync token:",
        error,
      );
    }
  }
  return ok;
}

export function setupPlayer(): Promise<boolean> {
  if (isSetup) return Promise.resolve(true);
  // Concurrent callers share one in-flight setup: reading the persisted
  // cache size adds an await before the native setup, and a second native
  // setupPlayer() during that window would race the first.
  if (setupInFlight) return setupInFlight;

  setupInFlight = (async () => {
    try {
      const maxSizeBytes = await getStoredCacheSizeBytes();
      await TrackPlayer.setupPlayer(buildPlayerConfig(maxSizeBytes));

      TrackPlayer.setCommands({
        capabilities: [
          PlayerCommand.PlayPause,
          PlayerCommand.Next,
          PlayerCommand.Previous,
          PlayerCommand.Stop,
          PlayerCommand.Seek,
        ],
      });

      isSetup = true;

      return true;
    } catch (error) {
      console.error("[playerSetup] Failed to setup TrackPlayer:", error);

      return false;
    } finally {
      setupInFlight = null;
    }
  })();

  return setupInFlight;
}
