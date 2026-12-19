import { useQuery } from '@tanstack/react-query';
import { fetchRemoteAlbum } from '../api/collections.api';
import { extractArtworkColors } from '@/features/artwork-colors';
import { libraryApi } from '@/features/library/api/library.api';
import { Collection, CollectionTrack } from '../types';
import { PlaylistWithSongs } from '@/features/library/types';
import type { PlaylistTrack } from '@/features/playback';
import { mixCoverImages, mixTrackId } from '@/features/home/utils/homeFeed';
import type { HomeSectionId, HomeSectionResponse } from '@/features/home/types';

// ─── Result shape ─────────────────────────────────────────────────────────────

interface CollectionResult {
    collection: Collection;
    /**
     * Full playlist tracks for local playlists — used by playPlaylist.
     * Undefined for remote albums. Missing-file tracks (Local backend) keep
     * their `streamUrl: ''` + `jobId` pending shape for the player to
     * resolve; they are never filtered or rewritten here.
     */
    rawSongs?: PlaylistTrack[];
    /** Playlist-scoped playback token returned by the API — pass straight to playPlaylist. */
    playbackToken?: string;
}

// ─── Mappers ──────────────────────────────────────────────────────────────────

function mapRemoteToCollection(raw: Awaited<ReturnType<typeof fetchRemoteAlbum>>): CollectionResult {
    const tracks: CollectionTrack[] = raw.tracks.map(t => ({
        id: t.id,
        title: t.title,
        artist: t.artist,
        album: t.album,
        artwork: t.artwork,
        duration: t.duration,
        previewUrl: t.preview,
        year: t.year,
        genre: t.genre,
        // Remote row ids are iTunes track ids — the shareable identity.
        externalId: t.id,
    }));

    return {
        collection: {
            id: raw.id,
            title: raw.title,
            artist: raw.artist,
            artwork: raw.artwork,
            type: raw.type,
            isRemote: true,
            description: raw.description,
            tracks,
            releaseDate: raw.releaseDate,
            genre: raw.genre,
        },
        // No rawSongs / playbackToken for remote albums
    };
}

function mapPlaylistToCollection(playlist: PlaylistWithSongs): CollectionResult {
    const tracks: CollectionTrack[] = (playlist.tracks ?? []).map(song => ({
        id: song.id,
        title: song.trackName,
        artist: song.artists?.[0]?.name ?? 'Unknown Artist',
        album: song.albumName ?? undefined,
        artwork: song.image || undefined,
        duration: String(song.duration),
        year: song.createdAt ? new Date(song.createdAt).getFullYear().toString() : undefined,
        songId: song.id,
        // Shareable external identities (`id` here is the server UUID and
        // must never be shared). Empty strings collapse to undefined.
        youtubeId: song.youtubeId || undefined,
        externalId: song.externalId ?? undefined,
    }));

    return {
        collection: {
            id: playlist.id,
            title: playlist.name,
            artist: playlist.user?.name ?? 'Unknown User',
            artwork: playlist.thumbnailUrl ?? undefined,
            type: 'playlist',
            isRemote: false,
            description: playlist.description,
            tracks,
            releaseDate: playlist.createdAt,
            user: {
                id: playlist.user?.id ?? '',
                name: playlist.user?.name ?? 'Unknown User',
            },
            isPublic: playlist.isPublic,
            isSystem: playlist.isSystem,
            shareId: playlist.shareId,
        },
        rawSongs: playlist.tracks,
        playbackToken: playlist.playbackToken,
    };
}

/**
 * Map a cached home section (`['home', section]`) onto the unified
 * Collection shape. Pure: the mix screen reads the home query itself (same
 * key + same fetcher as the home card, so it opens from cache) and maps
 * here — the cache entry stays a HomeSectionResponse for both readers.
 */
export function mapHomeSectionToCollection(
    section: HomeSectionId,
    raw: HomeSectionResponse,
): Collection {
    const tracks: CollectionTrack[] = [];
    for (const item of raw.items) {
        const trackId = mixTrackId(item);
        if (!trackId) continue;
        tracks.push({
            id: trackId,
            title: item.trackName,
            artist: item.artistName,
            artwork: item.image ?? undefined,
            duration: item.duration != null ? String(item.duration) : '',
            songId: item.songId ?? undefined,
            youtubeId: item.youtubeId ?? undefined,
            trackKey: item.trackKey ?? undefined,
        });
    }

    return {
        id: section,
        title: raw.title,
        artist: 'Made for you',
        artwork: mixCoverImages(raw.items),
        // 'playlist' type so the header shows its Play controls; isMix
        // suppresses share/edit/delete/remove for these read-only mixes.
        type: 'playlist',
        isRemote: true,
        isMix: true,
        tracks,
    };
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export const useCollection = (id: string, isRemote: boolean) => {
    const query = useQuery<CollectionResult, Error>({
        queryKey: ['collection', id, isRemote],
        queryFn: async () => {
            const result = isRemote
                ? mapRemoteToCollection(await fetchRemoteAlbum(id))
                : mapPlaylistToCollection(await libraryApi.getPlaylistWithSongs(id));
            // Warm the artwork palette as soon as data lands so the detail
            // header usually paints its artwork-accented controls on first
            // paint (module cache shared with useArtworkColors).
            const warmUrl = Array.isArray(result.collection.artwork)
                ? result.collection.artwork[0]
                : result.collection.artwork;
            if (warmUrl) void extractArtworkColors(warmUrl);
            return result;
        },
        enabled: !!id,
        staleTime: 1000 * 60 * 60, // 1 hour
    });

    return {
        data: query.data?.collection,
        rawSongs: query.data?.rawSongs,
        playbackToken: query.data?.playbackToken,
        isLoading: query.isLoading,
        isError: query.isError,
        refetch: query.refetch,
    };
};
