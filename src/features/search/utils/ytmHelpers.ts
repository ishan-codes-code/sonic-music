import { formatDuration } from './itunesHelpers';
import type { CleanedSearchResult } from '../types';

// One item of GET /search (backend YouTube Music search). Pure mapping lives
// here — not in ytmSearch.api.ts — so unit tests can import it without the
// apiClient (axios + SecureStore) chain.

export interface YtmSearchItem {
  youtubeId: string;
  trackName: string;
  artistName: string;
  albumName: string | null;
  durationSec: number | null;
  image: string | null;
  source: 'ytm';
}

export function mapYtmResult(item: YtmSearchItem): CleanedSearchResult {
  return {
    id: item.youtubeId,
    title: item.trackName,
    artist: item.artistName,
    album: item.albumName ?? '',
    artwork: item.image ?? undefined,
    preview: '',
    duration: formatDuration((item.durationSec ?? 0) * 1000),
    durationSec: item.durationSec ?? undefined,
    year: '',
    genre: '',
    type: 'song',
    source: 'ytm',
    youtubeId: item.youtubeId,
  };
}
