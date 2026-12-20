import React, { useCallback } from 'react';
import { FlatList, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useArtistMix, useOnRepeat, useRediscover } from '../hooks/useFeedSections';
import { MIX_SECTION_IDS } from '../types';
import type { HomeSectionId } from '../types';
import MixCard from './MixCard';
import { horizontalCardGetItemLayout } from './HorizontalSongCard';

// ─── Made for you ─────────────────────────────────────────────────────────────
// Slots in a fixed order (On Repeat, artist mix, Rediscover), each the same
// size in every state (skeleton / retry / content), so nothing shifts as
// requests finish. A mix that resolved empty takes no slot; the heading
// hides only when all three mixes have resolved empty with nothing saved
// to show.

interface MadeForYouSectionProps {
    onMixPress: (section: HomeSectionId) => void;
}

const keyExtractor = (section: HomeSectionId) => section;

const MadeForYouSection = React.memo(({ onMixPress }: MadeForYouSectionProps) => {
    const onRepeat = useOnRepeat();
    const artistMix = useArtistMix();
    const rediscover = useRediscover();

    // A mix with empty retained data takes no slot even when its refetch
    // errored (MixCard would render null for it, leaving a blank stride);
    // errors without data keep their slot so users can retry.
    const isResolvedEmpty = (
        query: typeof onRepeat,
    ) => !query.isLoading && query.data !== undefined && query.data.items.length === 0;

    // Fixed order, empty mixes filtered out (no blank slot). Loading,
    // error-without-data, and saved-data mixes keep their slot.
    const visibleSections = MIX_SECTION_IDS.filter((section) => {
        if (section === 'on-repeat') return !isResolvedEmpty(onRepeat);
        if (section === 'artist-mix') return !isResolvedEmpty(artistMix);
        return !isResolvedEmpty(rediscover);
    });

    const renderItem = useCallback(
        ({ item }: { item: HomeSectionId }) => <MixCard section={item} onPress={onMixPress} />,
        [onMixPress],
    );

    if (visibleSections.length === 0) return null;

    return (
        <View>
            <View className="px-4 pt-6 pb-3">
                <Text className="text-xl text-foreground tracking-tight font-display">
                    Made for you
                </Text>
            </View>
            <FlatList
                data={visibleSections}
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
});

MadeForYouSection.displayName = 'MadeForYouSection';

export default MadeForYouSection;
