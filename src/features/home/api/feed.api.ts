import axios from 'axios';
import { CleanedSearchResult, ItunesV2ItemResult, ItunesV2Feed } from '../types';
import type { HomeSectionId, HomeSectionItem, HomeSectionResponse } from '../types';
import { upgradeArtwork } from '@/features/search/utils/itunesHelpers';
import { apiClient } from '@/api/apiClient';

// ─── Endpoints ────────────────────────────────────────────────────────────────

const V2_BASE = 'https://rss.marketingtools.apple.com/api/v2/in/music';
// 25 (verified against the live endpoint): the feed only renders the first
// 20 of each chart, so requesting 100 just over-fetches and over-parses.
const TOP_SONGS_URL = `${V2_BASE}/most-played/25/songs.json`;
const TOP_ALBUMS_URL = `${V2_BASE}/most-played/25/albums.json`;

// ─── Mappers ──────────────────────────────────────────────────────────────────

const mapEntryV2 = (entry: ItunesV2ItemResult): CleanedSearchResult => ({
    id: entry.id,
    title: entry.name,
    artist: entry.artistName,
    album: entry.kind === 'albums' ? entry.name : '',
    artwork: upgradeArtwork(entry.artworkUrl100),
    preview: '',
    duration: '',
    year: entry.releaseDate ? new Date(entry.releaseDate).getFullYear().toString() : '',
    genre: entry.genres?.[0]?.name ?? 'Music',
    type: entry.kind === 'albums' ? 'album' : 'song',
});

// ─── Fetchers ─────────────────────────────────────────────────────────────────

export const fetchTopSongs = async (signal?: AbortSignal): Promise<CleanedSearchResult[]> => {
    const { data } = await axios.get<ItunesV2Feed>(TOP_SONGS_URL, { signal });
    return (data.feed.results ?? []).map(mapEntryV2);
};

export const fetchTopAlbums = async (signal?: AbortSignal): Promise<CleanedSearchResult[]> => {
    const { data } = await axios.get<ItunesV2Feed>(TOP_ALBUMS_URL, { signal });
    return (data.feed.results ?? []).map(mapEntryV2);
};

// ─── Backend home sections (GET /home/<section>) ──────────────────────────────

const asStringOrNull = (value: unknown): string | null =>
    typeof value === 'string' && value.length > 0 ? value : null;

const asDurationOrNull = (value: unknown): number | null => {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    return null;
};

const normalizeHomeItem = (raw: unknown): HomeSectionItem | null => {
    if (!raw || typeof raw !== 'object') return null;
    const item = raw as Record<string, unknown>;
    const trackName = typeof item.trackName === 'string' ? item.trackName : '';
    if (!trackName) return null;
    const songId = asStringOrNull(item.songId);
    const youtubeId = asStringOrNull(item.youtubeId);
    const trackKey = asStringOrNull(item.trackKey);
    // Items with no playable identity can never render or play — drop them.
    if (!songId && !youtubeId && !trackKey) return null;
    return {
        songId,
        youtubeId,
        trackKey,
        trackName,
        artistName: typeof item.artistName === 'string' ? item.artistName : '',
        image: asStringOrNull(item.image),
        duration: asDurationOrNull(item.duration),
    };
};

/**
 * Fetch one personalised home section. A malformed payload normalizes to an
 * empty section (title falls back to ''), so callers hide it instead of
 * rendering a broken row.
 */
export const fetchHomeSection = async (
    section: HomeSectionId,
    signal?: AbortSignal,
): Promise<HomeSectionResponse> => {
    const { data } = await apiClient.get(`/home/${section}`, { signal });
    const payload = (data ?? {}) as { title?: unknown; items?: unknown };
    const rawItems = Array.isArray(payload.items) ? payload.items : [];
    const items = rawItems
        .map(normalizeHomeItem)
        .filter((item): item is HomeSectionItem => item !== null);
    return {
        title: typeof payload.title === 'string' ? payload.title : '',
        items,
    };
};
