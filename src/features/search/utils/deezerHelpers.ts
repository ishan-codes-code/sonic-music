import type { CleanedSearchResult } from '../types';

// One item of Deezer GET /search/artist (only the fields we read). Pure
// mapping lives here — not in deezerSearch.api.ts — so unit tests can import
// it without any network chain.

export interface DeezerArtistSearchItem {
  id: number;
  name: string;
  picture?: string;
  picture_small?: string;
  picture_medium?: string;
  picture_big?: string;
  picture_xl?: string;
  nb_fan?: number;
}

export function mapDeezerArtistSearchResult(item: DeezerArtistSearchItem): CleanedSearchResult {
  return {
    id: String(item.id),
    title: item.name ?? '',
    artist: item.name ?? '',
    album: '',
    artwork: item.picture_big ?? item.picture_medium ?? item.picture_xl ?? undefined,
    preview: '',
    duration: '',
    year: '',
    genre: '',
    type: 'artist',
    source: 'deezer',
  };
}
