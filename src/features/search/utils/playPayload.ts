import type { CleanedSearchResult } from '../types';
import type { PlaySongMetadata } from '../../playback/types';

/**
 * Resolve a search row's duration to whole seconds for `/song/play` payloads.
 *
 * Prefers the exact `durationSec` the mapper stored; falls back to parsing the
 * display string ("m:ss" / "h:mm:ss") so rows persisted before `durationSec`
 * existed (Recents) still send a correct duration. Returns `undefined` when
 * there is no usable duration — never NaN, and never the minutes-only number
 * that `parseInt("3:45")` produces.
 */
export function durationToSeconds(
  song: Pick<CleanedSearchResult, 'durationSec' | 'duration'>,
): number | undefined {
  if (
    typeof song.durationSec === 'number' &&
    Number.isFinite(song.durationSec) &&
    song.durationSec > 0
  ) {
    return song.durationSec;
  }

  if (typeof song.duration !== 'string') return undefined;
  const parts = song.duration.trim().split(':');
  if (parts.length < 2 || parts.length > 3) return undefined;
  if (!parts.every((part) => /^\d+$/.test(part))) return undefined;

  const values = parts.map(Number);
  const total =
    values.length === 2
      ? values[0] * 60 + values[1]
      : values[0] * 3600 + values[1] * 60 + values[2];
  return total > 0 ? total : undefined;
}

/**
 * Build the `/song/play` metadata payload for a search row.
 *
 * iTunes rows (source undefined or 'itunes') identify by `externalId`; YouTube
 * Music rows identify by `youtubeId` and carry no `externalId` (the video id
 * is not an iTunes id and must never be sent as one).
 */
export function buildPlayPayload(song: CleanedSearchResult): PlaySongMetadata {
  const duration = durationToSeconds(song);
  const albumName = song.album || undefined;

  if (song.source === 'ytm') {
    return {
      trackName: song.title,
      artistName: song.artist,
      image: song.artwork,
      duration,
      albumName,
      youtubeId: song.youtubeId ?? song.id,
    };
  }

  return {
    trackName: song.title,
    artistName: song.artist,
    image: song.artwork,
    duration,
    albumName,
    externalId: song.id,
  };
}
