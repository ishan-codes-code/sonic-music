import React, { useCallback, useMemo, useState } from 'react';
import { View, FlatList, Dimensions, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { Text } from '@/components/ui/text';
import type { CleanedSearchResult } from '@/features/search/types';
import type { PlaySongMetadata } from '@/features/playback/types';
import { chunkSongsIntoColumns } from '../utils/artistHelpers';
import ArtistSongRow from './ArtistSongRow';
import { cn } from '@/lib/utils';

const SCREEN_WIDTH = Dimensions.get('window').width;
const ROW_HEIGHT = 64;
const ROWS_PER_COLUMN = 4;
const MAX_SONGS = 24;

interface ArtistTopSongsSectionProps {
    songs: readonly CleanedSearchResult[];
    onSongPress: (song: CleanedSearchResult) => void;
    onPlayNext: (payload: PlaySongMetadata) => void;
    onAddToQueue: (payload: PlaySongMetadata) => void;
}

interface SongColumnProps {
    songs: CleanedSearchResult[];
    onSongPress: (song: CleanedSearchResult) => void;
    onPlayNext: (payload: PlaySongMetadata) => void;
    onAddToQueue: (payload: PlaySongMetadata) => void;
}

// One 100vw pager page: up to 4 static rows (no virtualization needed).
const SongColumn = React.memo(({ songs, onSongPress, onPlayNext, onAddToQueue }: SongColumnProps) => (
    <View style={{ width: SCREEN_WIDTH }}>
        {songs.map((song) => (
            <ArtistSongRow
                key={song.id}
                song={song}
                onPress={onSongPress}
                onPlayNext={onPlayNext}
                onAddToQueue={onAddToQueue}
            />
        ))}
    </View>
));

SongColumn.displayName = 'SongColumn';

function ArtistTopSongsSection({ songs, onSongPress, onPlayNext, onAddToQueue }: ArtistTopSongsSectionProps) {
    const columns = useMemo(
        () => chunkSongsIntoColumns(songs.slice(0, MAX_SONGS), ROWS_PER_COLUMN),
        [songs],
    );
    const [activePage, setActivePage] = useState(0);

    // Dots update ONLY on momentum end — never on onScroll ticks.
    const handleMomentumScrollEnd = useCallback(
        (event: NativeSyntheticEvent<NativeScrollEvent>) => {
            const page = Math.round(event.nativeEvent.contentOffset.x / SCREEN_WIDTH);
            setActivePage(Math.max(0, Math.min(page, columns.length - 1)));
        },
        [columns.length],
    );

    const keyExtractor = useCallback((_: CleanedSearchResult[], index: number) => String(index), []);

    const getItemLayout = useCallback(
        (_: unknown, index: number) => ({
            length: SCREEN_WIDTH,
            offset: SCREEN_WIDTH * index,
            index,
        }),
        [],
    );

    const renderColumn = useCallback(
        ({ item }: { item: CleanedSearchResult[] }) => (
            <SongColumn
                songs={item}
                onSongPress={onSongPress}
                onPlayNext={onPlayNext}
                onAddToQueue={onAddToQueue}
            />
        ),
        [onSongPress, onPlayNext, onAddToQueue],
    );

    if (columns.length === 0) return null;

    // Columns fill in order, so the first is always the tallest: the pager
    // height fits it exactly (a lone short column gets no dead space).
    const pagerHeight = columns[0].length * ROW_HEIGHT;

    return (
        <View className="pt-5">
            <View className="flex-row items-center justify-between px-4 mb-1">
                <Text className="text-xl font-display text-foreground">Top Songs</Text>
                {columns.length > 1 && (
                    <View className="flex-row items-center gap-1.5" accessibilityLabel={`Page ${activePage + 1} of ${columns.length}`}>
                        {columns.map((_, index) => (
                            <View
                                key={index}
                                className={cn(
                                    'rounded-full',
                                    index === activePage ? 'w-5 h-1.5 bg-amber-400' : 'w-1.5 h-1.5 bg-white/20',
                                )}
                            />
                        ))}
                    </View>
                )}
            </View>
            <FlatList
                data={columns}
                horizontal
                pagingEnabled
                decelerationRate="fast"
                showsHorizontalScrollIndicator={false}
                keyExtractor={keyExtractor}
                renderItem={renderColumn}
                getItemLayout={getItemLayout}
                onMomentumScrollEnd={handleMomentumScrollEnd}
                style={{ height: pagerHeight }}
                initialNumToRender={2}
                windowSize={3}
                removeClippedSubviews={false}
            />
        </View>
    );
}

export default React.memo(ArtistTopSongsSection);
