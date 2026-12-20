import { apiClient } from '@/api/apiClient';
import type { CleanedSearchResult } from '../types';
import { mapYtmResult } from '../utils/ytmHelpers';

export { mapYtmResult } from '../utils/ytmHelpers';
export type { YtmSearchItem } from '../utils/ytmHelpers';

export const searchYtm = async (
  query: string,
  signal?: AbortSignal,
): Promise<CleanedSearchResult[]> => {
  if (!query.trim()) return [];

  const { data } = await apiClient.get('/search', {
    params: { q: query, limit: 15 },
    signal,
  });

  return (data || []).map(mapYtmResult);
};
