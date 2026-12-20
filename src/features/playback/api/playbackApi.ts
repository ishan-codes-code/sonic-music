import type {
  CorrectionResult,
  PlaySongDto,
  PlayResponseDto,
  ResolvedStream,
} from "../types";
import { resolveJob } from "../services/jobResolver";
import { mapCorrectionResult } from "../utils/correctionResult";
import {
  getPollingGeneration,
  JobPollingCancelledError,
} from "../services/pollingResolver";
import { playbackApi } from "./playback.api";

export async function resolveStream(
  payload: PlaySongDto,
  options?: { onJob?: (jobId: string) => void; shouldAbort?: () => boolean },
): Promise<ResolvedStream> {
  if (!payload || typeof payload !== "object") {
    throw new Error(
      "resolveStream: payload must be an object with songId or trackName + artistName",
    );
  }

  if ("songId" in payload) {
    if (!payload.songId || typeof payload.songId !== "string") {
      throw new Error(
        "resolveStream: songId is required when using songId payload",
      );
    }
  } else {
    if (!payload.trackName || !payload.artistName) {
      throw new Error(
        "resolveStream: payload must include trackName and artistName when songId is not provided",
      );
    }
  }
  // Capture before the initial network request: a server switch that lands
  // while `/songs/play` is in flight must invalidate this whole operation.
  const generation = getPollingGeneration();
  const response: PlayResponseDto = await playbackApi.play(payload);

  // Stale Server A response: reject before it can start polling, register a
  // job, or hand a foreign stream to the new session. Callers already let
  // JobPollingCancelledError through silently (see usePlayer).
  if (generation !== getPollingGeneration()) {
    throw new JobPollingCancelledError();
  }

  if (response.type === "job") {
    options?.onJob?.(response.jobId);
    // shouldAbort (playlist pending-track runs) aborts polling with
    // JobPollingCancelledError, like a server switch — the run going stale
    // stops the poll instead of landing a foreign stream.
    return resolveJob(response.jobId, generation, options?.shouldAbort);
  }

  // response.type === 'ready'
  return {
    song: response.song,
    playbackToken: response.playbackToken,
  };
}

/**
 * Ask the backend to re-resolve a song's audio from a YouTube URL. 400/404/
 * 409 become typed CorrectionResults; anything else (network errors, 5xx,
 * malformed bodies) propagates like the rest of the app. A server switch or
 * logout that lands mid-POST rejects the stale response (same generation
 * discipline as resolveStream) so the drawer can never register or poll an
 * old-server job; callers let JobPollingCancelledError through silently.
 */
export async function correctSong(
  songId: string,
  url: string,
): Promise<CorrectionResult> {
  const generation = getPollingGeneration();
  const checkFresh = () => {
    if (generation !== getPollingGeneration()) {
      throw new JobPollingCancelledError();
    }
  };
  try {
    const { status, data } = await playbackApi.correct(songId, url);
    checkFresh();
    return mapCorrectionResult(status, data);
  } catch (error: any) {
    // Error responses go stale the same way (a switched-away 409 must not
    // offer playback of an old-server song id).
    checkFresh();
    const status = error?.response?.status;
    if (
      typeof status === "number" &&
      (status === 400 || status === 404 || status === 409)
    ) {
      return mapCorrectionResult(status, error.response?.data);
    }
    throw error;
  }
}

export { playbackApi };
