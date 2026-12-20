import type { CleanedSearchResult } from '@/features/search/types';
import type { PlaySongDto } from '@/features/playback/types';
import type { HomeSectionId, HomeSectionItem, HomeSectionResponse } from '../types';

// ─── Persisted section cache keys ─────────────────────────────────────────────

/** AsyncStorage key prefix for persisted /home/* responses. */
export const HOME_SECTION_STORAGE_PREFIX = 'home-sections:v1:';

/**
 * Storage key for one section response, scoped to server + user so a saved
 * copy can never surface under a different backend or account.
 */
export function homeSectionStorageKey(
    serverUrl: string,
    userId: string,
    section: HomeSectionId,
): string {
    return `${HOME_SECTION_STORAGE_PREFIX}${encodeURIComponent(serverUrl)}:${encodeURIComponent(userId)}:${section}`;
}

// ─── Identity ─────────────────────────────────────────────────────────────────

/** Stable track identity for a home item: server song, else video, else trackKey. */
export function mixTrackId(
    item: Pick<HomeSectionItem, 'songId' | 'youtubeId' | 'trackKey'>,
): string | null {
    return item.songId ?? item.youtubeId ?? item.trackKey ?? null;
}

/** True when the item carries any playable identity (songId, youtubeId, or trackKey). */
export function hasHomeItemIdentity(
    item: Pick<HomeSectionItem, 'songId' | 'youtubeId' | 'trackKey'>,
): boolean {
    return mixTrackId(item) !== null;
}

/** Up to 4 cover images for a mix card (PlaylistArtwork collage), in order. */
export function mixCoverImages(items: HomeSectionItem[]): string[] {
    const images: string[] = [];
    for (const item of items) {
        if (item.image) images.push(item.image);
        if (images.length >= 4) break;
    }
    return images;
}

// ─── Playback payloads ────────────────────────────────────────────────────────

/**
 * Build the `/song/play` payload for a home item. Server songs play by
 * `songId`; everything else plays by `youtubeId` (preferred) or `trackKey` —
 * never as an `externalId` (that would resolve as a bogus new external song).
 * Returns null when the item carries no usable identity.
 */
export function buildHomePlayPayload(item: HomeSectionItem): PlaySongDto | null {
    if (item.songId) return { songId: item.songId };
    const base = {
        trackName: item.trackName,
        artistName: item.artistName,
        image: item.image ?? undefined,
        duration: item.duration ?? undefined,
    };
    if (item.youtubeId) return { ...base, youtubeId: item.youtubeId };
    if (item.trackKey) return { ...base, trackKey: item.trackKey };
    return null;
}

// ─── Because-you-played rows ──────────────────────────────────────────────────

const formatDuration = (seconds: number | null): string => {
    if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
};

/**
 * Map a home item onto the searched-song row shape for HorizontalSongCard.
 * Only items with a youtubeId can play as 'ytm' rows; the rest return null
 * and are skipped by the section.
 */
export function toYtmSearchResult(item: HomeSectionItem): CleanedSearchResult | null {
    if (!item.youtubeId) return null;
    return {
        id: item.youtubeId,
        title: item.trackName,
        artist: item.artistName,
        album: '',
        artwork: item.image ?? undefined,
        preview: '',
        duration: formatDuration(item.duration),
        durationSec: item.duration ?? undefined,
        year: '',
        genre: 'Music',
        type: 'song',
        source: 'ytm',
        youtubeId: item.youtubeId,
    };
}

export function toYtmSearchResults(items: HomeSectionItem[]): CleanedSearchResult[] {
    return items
        .map(toYtmSearchResult)
        .filter((row): row is CleanedSearchResult => row !== null);
}

// ─── Restored (persisted) sections ────────────────────────────────────────────

const asStoredStringOrNull = (value: unknown): string | null =>
    typeof value === 'string' && value.length > 0 ? value : null;

const asStoredDurationOrNull = (value: unknown): number | null =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;

/**
 * Validate a persisted section copy before it is restored into the query
 * cache. Items with no songId/youtubeId/trackKey are dropped (same rule as
 * the live normalize step), so a stale or hand-edited copy can never surface
 * unplayable rows.
 */
export function parseStoredHomeSection(raw: string | null): HomeSectionResponse | null {
    if (!raw) return null;
    let parsed: { title?: unknown; items?: unknown };
    try {
        parsed = JSON.parse(raw) as { title?: unknown; items?: unknown };
    } catch {
        return null;
    }
    // JSON null (or any other non-object) must not reach the property reads.
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.title !== 'string' || !Array.isArray(parsed.items)) return null;
    const items: HomeSectionItem[] = [];
    for (const entry of parsed.items) {
        if (!entry || typeof entry !== 'object') continue;
        const item = entry as Record<string, unknown>;
        if (typeof item.trackName !== 'string' || item.trackName.length === 0) continue;
        const normalized: HomeSectionItem = {
            songId: asStoredStringOrNull(item.songId),
            youtubeId: asStoredStringOrNull(item.youtubeId),
            trackKey: asStoredStringOrNull(item.trackKey),
            trackName: item.trackName,
            artistName: typeof item.artistName === 'string' ? item.artistName : '',
            image: asStoredStringOrNull(item.image),
            duration: asStoredDurationOrNull(item.duration),
        };
        if (!hasHomeItemIdentity(normalized)) continue;
        items.push(normalized);
    }
    return { title: parsed.title, items };
}

/** Minimal query-client surface needed to restore a persisted section. */
export interface HomeSectionRestoreClient {
    getQueryState: (queryKey: unknown[]) => { data?: unknown; dataUpdatedAt?: number } | undefined;
    setQueryData: (
        queryKey: unknown[],
        data: HomeSectionResponse,
        options?: { updatedAt?: number },
    ) => void;
}

/**
 * Restore a persisted section into the `['home', section]` cache with
 * `updatedAt: 0`, so it stays stale until a live fetch succeeds. Never
 * replaces fresher network data (an entry with data and a real timestamp).
 * Returns true when the stored copy was applied.
 */
export function restoreStoredHomeSection(
    client: HomeSectionRestoreClient,
    section: HomeSectionId,
    stored: HomeSectionResponse,
): boolean {
    const existing = client.getQueryState(['home', section]);
    if (existing?.data !== undefined && (existing.dataUpdatedAt ?? 0) > 0) {
        return false;
    }
    client.setQueryData(['home', section], stored, { updatedAt: 0 });
    return true;
}
