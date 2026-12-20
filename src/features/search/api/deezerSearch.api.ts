import type { CleanedSearchResult } from '../types';
import { mapDeezerArtistSearchResult } from '../utils/deezerHelpers';

export { mapDeezerArtistSearchResult } from '../utils/deezerHelpers';
export type { DeezerArtistSearchItem } from '../utils/deezerHelpers';

const DEEZER_SEARCH_URL = 'https://api.deezer.com/search/artist';

export const searchDeezerArtists = async (
  query: string,
  signal?: AbortSignal,
): Promise<CleanedSearchResult[]> => {
  if (!query.trim()) return [];

  const response = await fetch(
    `${DEEZER_SEARCH_URL}?q=${encodeURIComponent(query)}&limit=20`,
    { signal },
  );

  if (!response.ok) {
    throw new Error('Failed to fetch from Deezer API');
  }

  const data = await response.json();

  return (data.data ?? []).map(mapDeezerArtistSearchResult);
};
