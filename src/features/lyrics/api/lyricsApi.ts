import { apiClient } from '@/api/apiClient';
import type { LyricsResponse } from '../types';

export const lyricsApi = {
  // Throws on 404/503 — LyricsView maps those to inline states (the
  // endpoint is silenced in requestPolicy, so no toast ever fires).
  get: async (songId: string): Promise<LyricsResponse> => {
    const { data } = await apiClient.get(`/song/${songId}/lyrics`);
    return data;
  },
};
