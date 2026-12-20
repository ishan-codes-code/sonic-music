import React, { useCallback, useMemo } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { CleanedSearchResult } from '@/features/search/types';
import type { PlaySongMetadata } from '@/features/playback/types';
import { MINIPLAYER_LIST_BOTTOM_PADDING } from '@/features/miniplayer/constants';
import FeedSection from '../components/FeedSection';
import HomeFeedHeader from '../components/HomeFeedHeader';
import { ContinueListeningCard } from '../components/ContinueListeningCard';
import MadeForYouSection from '../components/MadeForYouSection';
import BecauseYouPlayedSection from '../components/BecauseYouPlayedSection';
import { refetchStaleHomeQueries, useTopAlbums, useTopSongs } from '../hooks/useFeedSections';
import type { HomeSectionId } from '../types';

// ─── Sections (display order) ─────────────────────────────────────────────────
// greeting → Continue listening → Made for you → Because you played →
// Trending Songs → Top Albums. You Might Also Like and Trending Now were
// removed with the chart subsets that fed them.

type HomeListSectionId =
    | 'greeting'
    | 'continue-listening'
    | 'made-for-you'
    | 'because-you-played'
    | 'top-songs'
    | 'top-albums';

const LIST_SECTIONS: { id: HomeListSectionId }[] = [
    { id: 'greeting' },
    { id: 'continue-listening' },
    { id: 'made-for-you' },
    { id: 'because-you-played' },
    { id: 'top-songs' },
    { id: 'top-albums' },
];

const keyExtractor = (section: { id: HomeListSectionId }) => section.id;

// ─── Chart sections (each owns its query) ─────────────────────────────────────

interface ChartSectionProps {
    onSongPress?: (song: CleanedSearchResult) => void;
    onPlayNext: (payload: PlaySongMetadata) => void;
    onAddToQueue: (payload: PlaySongMetadata) => void;
}

const TrendingSongsSection = React.memo(
    ({ onSongPress, onPlayNext, onAddToQueue }: ChartSectionProps) => {
        const query = useTopSongs();
        const refetch = query.refetch;
        const songs = useMemo(() => (query.data ?? []).slice(0, 20), [query.data]);
        const handleRetry = useCallback(() => {
            void refetch();
        }, [refetch]);
        return (
            <FeedSection
                title="Trending Songs"
                subtitle="The most played tracks in India today"
                songs={songs}
                isLoading={query.isLoading}
                isError={query.isError}
                horizontal
                onRetry={handleRetry}
                onSongPress={onSongPress}
                onPlayNext={onPlayNext}
                onAddToQueue={onAddToQueue}
            />
        );
    },
);
TrendingSongsSection.displayName = 'TrendingSongsSection';

const TopAlbumsSection = React.memo(
    ({ onSongPress, onPlayNext, onAddToQueue }: ChartSectionProps) => {
        const query = useTopAlbums();
        const refetch = query.refetch;
        const songs = useMemo(() => (query.data ?? []).slice(0, 20), [query.data]);
        const handleRetry = useCallback(() => {
            void refetch();
        }, [refetch]);
        return (
            <FeedSection
                title="Top Albums"
                subtitle="India's most popular records right now"
                songs={songs}
                isLoading={query.isLoading}
                isError={query.isError}
                horizontal
                onRetry={handleRetry}
                onSongPress={onSongPress}
                onPlayNext={onPlayNext}
                onAddToQueue={onAddToQueue}
            />
        );
    },
);
TopAlbumsSection.displayName = 'TopAlbumsSection';

// ─── Screen ───────────────────────────────────────────────────────────────────
// A virtualised FlatList of sections: the screen itself subscribes to no
// section query, so one section updating never re-renders the others (each
// section component is memoised and owns its query).

interface HomeFeedProps {
    onSongPress?: (song: CleanedSearchResult) => void;
    onPlayNext: (payload: PlaySongMetadata) => void;
    onAddToQueue: (payload: PlaySongMetadata) => void;
}

const HomeFeedScreen = React.memo(({ onSongPress, onPlayNext, onAddToQueue }: HomeFeedProps) => {
    const router = useRouter();
    const queryClient = useQueryClient();
    const insets = useSafeAreaInsets();

    // Refetch stale home sections when Home regains focus (fresh entries
    // inside the 10-minute staleTime are left alone).
    useFocusEffect(
        useCallback(() => {
            refetchStaleHomeQueries(queryClient);
        }, [queryClient]),
    );

    const handleSongPress = useCallback(
        (item: CleanedSearchResult) => {
            if (item.type === 'album') {
                router.push({
                    pathname: '/collections/[id]',
                    params: { id: item.id, isRemote: 'true', from: 'home' },
                });
                return;
            }
            onSongPress?.(item);
        },
        [onSongPress, router],
    );

    const handleMixPress = useCallback(
        (section: HomeSectionId) => {
            router.push({
                pathname: '/collections/[id]',
                params: { id: section, mix: section, from: 'home' },
            });
        },
        [router],
    );

    const renderItem = useCallback(
        ({ item }: { item: { id: HomeListSectionId } }) => {
            switch (item.id) {
                case 'greeting':
                    return <HomeFeedHeader />;
                case 'continue-listening':
                    return (
                        <>
                            <ContinueListeningCard />
                            {/* Divider */}
                            <View className="h-px bg-border/40 mx-4 mb-1" />
                        </>
                    );
                case 'made-for-you':
                    return <MadeForYouSection onMixPress={handleMixPress} />;
                case 'because-you-played':
                    return (
                        <BecauseYouPlayedSection
                            onSongPress={handleSongPress}
                            onPlayNext={onPlayNext}
                            onAddToQueue={onAddToQueue}
                        />
                    );
                case 'top-songs':
                    return (
                        <TrendingSongsSection
                            onSongPress={handleSongPress}
                            onPlayNext={onPlayNext}
                            onAddToQueue={onAddToQueue}
                        />
                    );
                case 'top-albums':
                    return (
                        <TopAlbumsSection
                            onSongPress={handleSongPress}
                            onPlayNext={onPlayNext}
                            onAddToQueue={onAddToQueue}
                        />
                    );
            }
        },
        [handleSongPress, handleMixPress, onPlayNext, onAddToQueue],
    );

    return (
        <FlatList
            data={LIST_SECTIONS}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: MINIPLAYER_LIST_BOTTOM_PADDING + insets.bottom }}
            bounces
            overScrollMode="always"
            initialNumToRender={3}
            maxToRenderPerBatch={3}
            windowSize={5}
        />
    );
});

HomeFeedScreen.displayName = 'HomeFeedScreen';

export default HomeFeedScreen;
