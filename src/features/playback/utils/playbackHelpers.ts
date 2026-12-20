import { PlaybackTrack, Song, TrackSource } from "../types";
import {
  buildPlaybackHeaders,
  hasUsableStreamUrl,
} from "./streamHelpers";

export async function createPlaybackTrack(
  song: Song,
  playbackToken: string,
  options?: { isManualAdd?: boolean; source?: TrackSource; mediaId?: string },
): Promise<PlaybackTrack> {
  if (!song.id) {
    throw new Error("Song is missing id");
  }
  // The native queue must never hold an unplayable URL: pending playlist
  // tracks (streamUrl '') resolve through the job endpoint first, and every
  // caller routes through this choke point.
  if (!hasUsableStreamUrl(song.streamUrl)) {
    throw new Error("Song has no playable stream URL yet");
  }

  // The backend-provided stream URL goes to the native player verbatim —
  // never rebuilt, never appended to — with the playback token (not the
  // user's access token) attached up front in the track headers, so the
  // headers are present before the native player starts loading.
  const headers = buildPlaybackHeaders(playbackToken);
  return {
    url: { uri: song.streamUrl, headers },
    // Manual picks carry caller-issued unique ids so a Play Next / Add to
    // Queue copy never shares its trackMap entry with a playlist copy of the
    // same song; every other track keeps the song id.
    mediaId: options?.mediaId ?? song.id,
    title: song.trackName,
    artist: song.artists?.map((a: any) => a.name).join(", "),
    artworkUrl:
      song.image ||
      (song.youtubeId
        ? `https://img.youtube.com/vi/${song.youtubeId}/maxresdefault.jpg`
        : undefined),
    duration: song.duration,
    mimeType: "audio/aac",
    song,
    isManualAdd: options?.isManualAdd,
    source: options?.source,
  };
}

