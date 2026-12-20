import TrackPlayer from "@rntp/player";
import { usePlaybackStore } from "../store/usePlaybackStore";
import { useJobStore } from "../store/useJobStore";
import { resolveJob } from "./jobResolver";
import {
  getPollingGeneration,
  isJobPollingCancelled,
} from "./pollingResolver";
import { createPlaybackTrack } from "../utils/playbackHelpers";
import type { PlaybackTrack } from "../types";
import {
  invalidateFixedSongCaches,
  type InvalidationClient,
} from "../utils/correctionCaches";
import { toastImperative } from "@/features/Toast/utils/toastSingleton";

// Songs with a correction job currently in flight. A second correction for
// the same song while one runs is ignored with a toast (see startAudioFix).
const runningFixes = new Set<string>();

/** True while a correction job for `songId` is in flight in this session. */
export function isAudioFixRunning(songId: string): boolean {
  return runningFixes.has(songId);
}

export type StartAudioFixArgs = {
  songId: string;
  jobId: string;
  /** Injected (same discipline as the HTTP client) — the worker is module-level. */
  queryClient: InvalidationClient;
};

/**
 * Background audio fix: poll a correction job to completion, then swap the
 * new audio into every queued copy of the song in place. Module-level on
 * purpose — dismissing the FixSongDrawer does not cancel it.
 *
 * On completed: the song keeps its id (and queue positions); only its audio
 * (stream URL, youtubeId, duration) changes. The store, the active media
 * item (restarted from 0:00, playing-or-paused preserved), all other queued
 * copies, and the cached song DTOs are updated together.
 * On failed/timeout: a toast; the backend keeps the old audio, nothing else
 * changes. Cancellation (server switch) is silent, like the play flow.
 */
export async function startAudioFix({
  songId,
  jobId,
  queryClient,
}: StartAudioFixArgs): Promise<void> {
  if (runningFixes.has(songId)) {
    toastImperative.show({ type: "info", text1: "Already fixing this song…" });
    return;
  }
  runningFixes.add(songId);
  try {
    // Registered in the shared job store, like play-flow jobs.
    useJobStore.getState().addJob(jobId);
    // Capture before polling so a server switch mid-poll invalidates us.
    const generation = getPollingGeneration();

    let resolved;
    try {
      resolved = await resolveJob(jobId, generation);
    } catch (error) {
      if (isJobPollingCancelled(error)) return;
      const message =
        error instanceof Error && error.message
          ? error.message
          : "Audio fix failed";
      toastImperative.show({
        type: "error",
        text1: message,
        visibilityTime: 4000,
      });
      return;
    }

    // A switch that landed between the last poll and now must not write a
    // foreign song into the new session.
    if (generation !== getPollingGeneration()) return;

    const { song, playbackToken } = resolved;
    const store = usePlaybackStore.getState();

    // Replace every queued copy (active + upcoming) in place: same mediaId,
    // new audio. Copies match by mediaId or by mapped song id — manual picks
    // carry unique media ids — and each copy keeps its own mediaId, flags,
    // and source, so a manual copy stays manual. Queue order, radio state,
    // and play-order slots are untouched.
    const queue = await TrackPlayer.getQueue();
    let currentReplacement: PlaybackTrack | null = null;
    for (let i = 0; i < queue.length; i++) {
      const liveId = queue[i]?.mediaId ?? null;
      const prev = liveId ? store.trackMap[liveId] : undefined;
      if (liveId !== song.id && prev?.song?.id !== song.id) continue;
      const replacement = await createPlaybackTrack(song, playbackToken, {
        isManualAdd: prev?.isManualAdd ?? false,
        source: prev?.source,
        mediaId: liveId ?? song.id,
      });
      store.addTrackToMap(replacement);
      await TrackPlayer.replaceMediaItem(i, replacement);
      if (liveId !== null && liveId === store.currentTrack?.mediaId) {
        currentReplacement = replacement;
      }
    }

    invalidateFixedSongCaches(queryClient);
    store.notifyQueueUpdate();

    if (store.currentSong?.id === song.id) {
      const wasPlaying = store.status === "playing";
      // No live copy replaced (empty native queue): build the fallback from
      // the corrected song, keeping the old mediaId and flags so identity
      // survives the swap.
      const prev = store.currentTrack;
      const fallback =
        currentReplacement ??
        (await createPlaybackTrack(song, playbackToken, {
          isManualAdd: prev?.isManualAdd ?? false,
          source: prev?.source,
          mediaId: prev?.mediaId ?? song.id,
        }));
      if (!currentReplacement) store.addTrackToMap(fallback);
      store.setCurrentSong(song, fallback);
      store.setDuration(song.duration);
      store.setStream(song.streamUrl);
      store.setPosition(0);
      try {
        if (wasPlaying) {
          await TrackPlayer.play();
        } else {
          await TrackPlayer.pause();
        }
        await TrackPlayer.seekTo(0);
      } catch {
        // Best effort: a freshly replaced item starts at 0:00 by itself.
      }
      toastImperative.show({
        type: "success",
        text1: "Fixed. Playing the new version.",
        visibilityTime: 3000,
      });
    } else {
      toastImperative.show({
        type: "success",
        text1: `Fixed the audio for ${song.trackName}.`,
        visibilityTime: 3000,
      });
    }
  } catch {
    // Anything unexpected after a completed poll (track build / native
    // replace): the job itself succeeded, but the swap did not happen.
    toastImperative.show({
      type: "error",
      text1: "Couldn't switch to the new audio.",
      visibilityTime: 4000,
    });
  } finally {
    runningFixes.delete(songId);
  }
}
