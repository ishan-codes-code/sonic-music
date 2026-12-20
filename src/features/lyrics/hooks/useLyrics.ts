import { useQuery } from '@tanstack/react-query';
import { lyricsApi } from '../api/lyricsApi';
import { lyricsKeys } from '../api/lyricsKeys';
import type { LyricsResponse } from '../types';

// Synced/plain lyrics change only when the backend re-matches (after a
// correction changes duration) — and corrections invalidate these keys — so
// a long stale window is safe.
const LYRICS_STALE_TIME_MS = 10 * 60 * 1000;

// Backend Song.id values are UUIDs. Optimistic tracks carry `temp_…` ids
// until the backend resolves them — those must never hit the lyrics route.
const BACKEND_SONG_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True only for a resolved backend Song.id (never for optimistic temp ids). */
export function isBackendSongId(
  songId: string | null | undefined,
): songId is string {
  return (
    !!songId &&
    !songId.startsWith('temp_') &&
    BACKEND_SONG_ID_PATTERN.test(songId)
  );
}

/**
 * Lyrics for one song. Fetches only when `enabled` (the lyrics view is open)
 * and the id is a resolved backend Song.id — nothing is fetched while the
 * view is closed or while an optimistic `temp_…` track is still resolving.
 */
export function useLyrics(songId: string | null | undefined, enabled: boolean) {
  const query = useQuery<LyricsResponse, Error>({
    queryKey: lyricsKeys.song(songId ?? ''),
    queryFn: () => {
      if (!isBackendSongId(songId)) {
        throw new Error('useLyrics: missing backend songId');
      }
      return lyricsApi.get(songId);
    },
    enabled: enabled && isBackendSongId(songId),
    staleTime: LYRICS_STALE_TIME_MS,
    retry: 1,
  });

  return {
    data: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
