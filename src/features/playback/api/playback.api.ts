import { apiClient } from '@/api/apiClient';
import type { PlaySongDto, PlayResponseDto, PlayJobResponse, CorrectSongResponseDto } from '../types';

export const playbackApi = {
    play: async (payload: PlaySongDto): Promise<PlayResponseDto> => {
        const { data } = await apiClient.post("/song/play", payload);
        return data;
    },

    getJob: async (jobId: string): Promise<PlayJobResponse> => {
        const { data } = await apiClient.get(`/song/job/${jobId}`);
        return data;
    },

    // Returns status alongside data: 200 vs 201 is the unchanged-vs-job signal.
    correct: async (songId: string, url: string): Promise<{ status: number; data: CorrectSongResponseDto }> => {
        const response = await apiClient.post(`/song/${songId}/correct`, { url });
        return { status: response.status, data: response.data };
    },
};
