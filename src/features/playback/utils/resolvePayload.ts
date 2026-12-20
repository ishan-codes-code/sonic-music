import type { PlaySongMetadata, SmartQueueTrack } from "../types";
import { durationToSeconds } from "../../search/utils/playPayload";

// Pure radio helpers, extracted from smartQueueService so the resolve payload
// is unit-testable without the native player. No React Native imports here.

function normalizeTrackText(value?: string) {
  return (value ?? "")
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/feat\.?|ft\.?|with|&/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getSignificantTokens(value?: string) {
  return normalizeTrackText(value)
    .split(" ")
    .filter((token) => token.length > 2);
}

function hasSoftTokenOverlap(source?: string, candidate?: string) {
  const sourceTokens = getSignificantTokens(source);
  if (sourceTokens.length === 0) return false;

  const candidateText = normalizeTrackText(candidate);
  if (!candidateText) return false;

  const matchedTokens = sourceTokens.filter((token) =>
    candidateText.includes(token),
  ).length;

  return matchedTokens / sourceTokens.length >= 0.5;
}

export function isSoftTrackMatch(
  recommendationTitle: string,
  recommendationArtist: string,
  resultTitle?: string,
  resultArtist?: string,
) {
  const titleMatches =
    hasSoftTokenOverlap(recommendationTitle, resultTitle) ||
    hasSoftTokenOverlap(resultTitle, recommendationTitle);
  const artistMatches =
    hasSoftTokenOverlap(recommendationArtist, resultArtist) ||
    hasSoftTokenOverlap(resultArtist, recommendationArtist);

  return titleMatches && artistMatches;
}

/**
 * Build the `/songs/play` payload for a smart-queue track.
 *
 * The iTunes-enriched branch identifies by `externalId` + `trackKey` and takes
 * text/artwork/duration from the enrichment (duration prefers the exact
 * `durationSec`); the fallback branch identifies by `trackKey` alone. Both
 * branches forward the recommendation's `youtubeId` hint when present.
 */
export function buildResolvePayload(
  track: SmartQueueTrack,
): PlaySongMetadata {
  const rec = track.recommendation;
  const itunes = track.enrichedTrack;

  if (
    itunes &&
    isSoftTrackMatch(rec.title, rec.artist, itunes.title, itunes.artist)
  ) {
    return {
      trackName: itunes.title,
      artistName: itunes.artist,
      image: itunes.artwork ?? rec.image ?? null,
      duration: durationToSeconds(itunes) ?? rec.duration ?? undefined,
      trackKey: rec.trackKey,
      externalId: itunes.id,
      albumName: itunes.album || undefined,
      youtubeId: rec.youtubeId ?? undefined,
    };
  }

  return {
    trackName: rec.title,
    artistName: rec.artist,
    image: rec.image ?? null,
    duration: rec.duration ?? undefined,
    trackKey: rec.trackKey,
    youtubeId: rec.youtubeId ?? undefined,
  };
}
