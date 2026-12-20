import { apiClient } from "@/api/apiClient";
import { buildRecommendParams } from "./recommendParams";
import type { RecommendQuery } from "./recommendParams";

export interface RecommendationTrack {
  title: string;
  artist: string;
  image?: string | null;
  duration?: number | null;
  trackKey: string;
  youtubeId?: string | null;
  score: number;
}

export type TasteSignalType = "manual_queue" | "play_next";

/**
 * Fetches personalized song recommendations based on recent listening habits.
 * The optional anchor seed becomes the backend's top seed and is excluded
 * from the results; it is sent only when set.
 */
export const getRecommendations = async (
  params?: RecommendQuery,
): Promise<RecommendationTrack[]> => {
  try {
    // The apiClient interceptor will automatically attach the Bearer token.
    const { data } = await apiClient.get("/recommend", {
      params: buildRecommendParams(params),
    });

    const recommendations = (data || []).map((item: any) => {
      return {
        title: item.trackName,
        artist: item.artistName,
        image: item.image,
        duration: item.duration,
        trackKey: item.trackKey,
        youtubeId: item.youtubeId,
        score: item.score,
      };
    });

    console.log("[recommendationApi] Recommendations:", recommendations.length);

    return recommendations;
  } catch (error: any) {
    if (error?.response?.status === 429) {
      console.warn("[recommendationApi] Rate limited (429). Returning empty.");
    } else {
      console.error(
        "[recommendationApi] Error fetching recommendations:",
        error?.response?.status || error.message,
      );
    }
    return [];
  }
};

/**
 * Fire-and-forget taste signal: tells the backend the user manually queued
 * a song, so it becomes a top-weighted seed for subsequent /recommend calls.
 * Never throws — safe to call without awaiting in the UX path.
 */
export const sendTasteSignal = async (
  songId: string,
  signalType: TasteSignalType,
): Promise<void> => {
  try {
    await apiClient.post("/listening/taste-signal", { songId, signalType });
  } catch (error: any) {
    console.warn(
      "[recommendationApi] Failed to send taste signal:",
      error?.response?.status || error?.message,
    );
  }
};
