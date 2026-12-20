import { useCallback } from 'react';
import * as Haptics from 'expo-haptics';
import { randomStartIndex } from '@/features/playback/utils/playOrder';
import { buildListTrackPayload } from '@/features/playback/utils/listQueue';
import type { PlaySongDto, PlaylistTrack } from '@/features/playback/types';
import type { Collection, CollectionTrack } from '../types';
import { usePlaybackStore } from '@/features/playback';

// ── Collection playback: Play all + song-press handling ────────────
// Split from CollectionScreen (move only). The screen owns data loading
// and passes the loaded collection + player commands in. Local playlists
// play through the playlist path; albums, remote collections, and mixes
// play as a list (from the tapped song onwards, resolving each row).


export function useCollectionPlayback(deps: {
    collection: Collection | undefined;
    rawSongs: PlaylistTrack[] | undefined;
    playbackToken: string | undefined;
    isThisQueueActive: boolean;
    play: (payload: PlaySongDto) => Promise<unknown>;
    playPlaylist: (songs: PlaylistTrack[], startIndex: number, playlistId: string, playbackToken?: string) => Promise<void>;
    playList: (tracks: readonly CollectionTrack[], startIndex: number, listId: string, opts?: { allowExternalId?: boolean }) => Promise<void>;
    playNext: (payload: PlaySongDto) => Promise<void>;
    addToQueue: (payload: PlaySongDto) => Promise<void>;
    skipToPlaylistIndex: (songs: PlaylistTrack[], playlistIndex: number, playlistId: string, playbackToken?: string) => Promise<void>;
    skipToListIndex: (tracks: readonly CollectionTrack[], listIndex: number, listId: string, opts?: { allowExternalId?: boolean }) => Promise<void>;
}) {
    const { collection, rawSongs, playbackToken, isThisQueueActive, play, playPlaylist, playList, playNext, addToQueue, skipToPlaylistIndex, skipToListIndex } = deps;

    // Stable queue handlers for the rows (rows must not call usePlayer()).
    const handlePlayNext = useCallback((payload: PlaySongDto) => {
        void playNext(payload);
    }, [playNext]);

    const handleAddToQueue = useCallback((payload: PlaySongDto) => {
        void addToQueue(payload);
    }, [addToQueue]);

    // ── Play all ─────────────────────────────────────────────────────────────
    const handlePlay = useCallback(() => {
        if (!collection || collection.tracks.length === 0) return;

        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

        if (collection.isMix || collection.isRemote) {
            // Album, remote collection, or mix — play as a list from track
            // 1. Header Play with shuffle on starts on a random song (a tap
            // starts on itself). Mix rows resolve by songId / youtubeId /
            // trackKey — never externalId.
            const start = usePlaybackStore.getState().shuffleEnabled
                ? randomStartIndex(collection.tracks.length, Math.random)
                : 0;
            playList(collection.tracks, start, collection.id, { allowExternalId: !collection.isMix });
            return;
        }

        if (rawSongs?.length) {
            // Local playlist — play the full queue at once. Header Play with
            // shuffle on starts on a random song (a tap starts on itself).
            const start = usePlaybackStore.getState().shuffleEnabled
                ? randomStartIndex(rawSongs.length, Math.random)
                : 0;
            playPlaylist(rawSongs, start, collection.id, playbackToken);
        }
        // Local playlist still loading its songs: nothing to play yet.
    }, [collection, rawSongs, playbackToken, playList, playPlaylist]);

    // ── Song press ───────────────────────────────────────────────────────────
    const handleSongPress = useCallback((track: CollectionTrack) => {
        const index = collection?.tracks.findIndex((t) => t.id === track.id) ?? -1;

        if (collection && (collection.isMix || collection.isRemote) && index !== -1) {
            // List tap: from that song onwards, resolving each row in play
            // order. Mix rows resolve by their own identity only — never
            // externalId.
            const opts = { allowExternalId: !collection.isMix };
            if (isThisQueueActive) {
                void skipToListIndex(collection.tracks, index, collection.id, opts);
            } else {
                playList(collection.tracks, index, collection.id, opts);
            }
            return;
        }

        if (collection && !collection.isRemote && rawSongs?.length && index !== -1) {
            if (isThisQueueActive) {
                // Playlist taps go by song identity, not collection index:
                // native positions diverge from playlist positions while
                // pending tracks resolve, while shuffled, and under manual
                // picks — and shuffle-on taps reshuffle after the tapped song.
                void skipToPlaylistIndex(rawSongs, index, collection.id, playbackToken);
            } else {
                // Play playlist starting from this index
                playPlaylist(rawSongs, index, collection.id, playbackToken);
            }
            return;
        }

        // Stale row or list still loading: play the single song by its own
        // identity (mix rows never as externalId).
        const payload = buildListTrackPayload(track, { allowExternalId: !collection?.isMix });
        if (payload) play(payload);
    }, [play, playPlaylist, playList, skipToPlaylistIndex, skipToListIndex, collection, isThisQueueActive, rawSongs, playbackToken]);

    return { handlePlay, handleSongPress, handlePlayNext, handleAddToQueue };
}
