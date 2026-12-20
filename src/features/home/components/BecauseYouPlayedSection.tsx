import React, { useCallback, useMemo } from 'react';
import { FlatList, View } from 'react-native';
import type { CleanedSearchResult } from '@/features/search/types';
import type { PlaySongMetadata } from '@/features/playback/types';
import { useBecauseYouPlayed } from '../hooks/useFeedSections';
import { toYtmSearchResults } from '../utils/homeFeed';
import HorizontalSongCard, { horizontalCardGetItemLayout } from './HorizontalSongCard';
import { SectionErrorState, SectionHeader } from './FeedSection';
import FeedSkeleton from './FeedSkeleton';

// ─── Because you played ───────────────────────────────────────────────────────
// Response title as the header, HorizontalSongCard row underneath. Only
// items carrying a youtubeId become playable 'ytm' rows; the rest are
// skipped. Hidden when nothing playable remains; the shared retry state
// shows on error.

interface BecauseYouPlayedSectionProps {
    onSongPress?: (song: CleanedSearchResult) => void;
    onPlayNext: (payload: PlaySongMetadata) => void;
    onAddToQueue: (payload: PlaySongMetadata) => void;
}

const keyExtractor = (item: CleanedSearchResult) => item.id;

const BecauseYouPlayedSection = React.memo(
    ({ onSongPress, onPlayNext, onAddToQueue }: BecauseYouPlayedSectionProps) => {
        const { data, isLoading, isError, refetch } = useBecauseYouPlayed();

        const rows = useMemo(
            () => (data ? toYtmSearchResults(data.items) : []),
            [data],
        );

        const handleRetry = useCallback(() => {
            void refetch();
        }, [refetch]);

        const renderItem = useCallback(
            ({ item }: { item: CleanedSearchResult }) => (
                <HorizontalSongCard
                    song={item}
                    onPress={onSongPress}
                    onPlayNext={onPlayNext}
                    onAddToQueue={onAddToQueue}
                />
            ),
            [onSongPress, onPlayNext, onAddToQueue],
        );

        if (isLoading) {
            return (
                <View>
                    <FeedSkeleton rows={4} horizontal />
                </View>
            );
        }

        // Error state only when there is no data to show (saved/stale data wins).
        if (isError && !data) {
            return <SectionErrorState onRetry={handleRetry} />;
        }

        if (!data || rows.length === 0) return null;

        return (
            <View>
                <SectionHeader title={data.title} subtitle="" />
                <FlatList
                    data={rows}
                    keyExtractor={keyExtractor}
                    renderItem={renderItem}
                    getItemLayout={horizontalCardGetItemLayout}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ paddingLeft: 16 }}
                    removeClippedSubviews={false}
                    maxToRenderPerBatch={3}
                    windowSize={5}
                    initialNumToRender={3}
                />
            </View>
        );
    },
);

BecauseYouPlayedSection.displayName = 'BecauseYouPlayedSection';

export default BecauseYouPlayedSection;
