import React, { useCallback, useMemo } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { RefreshCw } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { PlaylistArtwork } from '@/features/library/components/PlaylistArtwork';
import { useHomeSection } from '../hooks/useFeedSections';
import { mixCoverImages } from '../utils/homeFeed';
import type { HomeSectionId } from '../types';

// ─── Mix card ─────────────────────────────────────────────────────────────────
// One slot per personalised mix (On Repeat / artist mix / Rediscover),
// fixed order. Skeleton, retry, and content all use the identical outer
// box (160px cover + fixed-height title area), so the row never shifts as
// requests finish; a mix that resolved empty takes no slot. Each card owns
// its query.

interface MixCardProps {
    section: HomeSectionId;
    onPress: (section: HomeSectionId) => void;
}

const MixCard = React.memo(({ section, onPress }: MixCardProps) => {
    const { data, isLoading, isError, refetch } = useHomeSection(section);

    const coverImages = useMemo(
        () => (data ? mixCoverImages(data.items) : []),
        [data],
    );

    const handlePress = useCallback(() => {
        onPress(section);
    }, [onPress, section]);

    const handleRetry = useCallback(() => {
        void refetch();
    }, [refetch]);

    if (isLoading && !data) {
        return (
            <View className="w-40 mr-4">
                <Skeleton className="w-40 h-40 rounded-xl" />
                <View className="mt-3 px-1 h-9">
                    <Skeleton className="h-4 w-4/5 rounded-full mb-2" />
                    <Skeleton className="h-3 w-3/5 rounded-full" />
                </View>
            </View>
        );
    }

    if (isError && !data) {
        return (
            <TouchableOpacity
                activeOpacity={0.8}
                onPress={handleRetry}
                className="w-40 mr-4"
                accessibilityRole="button"
                accessibilityLabel="Retry loading mix"
            >
                <View className="w-40 h-40 rounded-xl bg-secondary/30 items-center justify-center">
                    <Icon as={RefreshCw} className="text-muted-foreground" size={24} />
                </View>
                <View className="mt-3 px-1 h-9">
                    <Text className="text-muted-foreground text-sm font-medium">Retry</Text>
                </View>
            </TouchableOpacity>
        );
    }

    if (!data || data.items.length === 0) {
        // Resolved empty: no slot at all (the section filters these out);
        // this only guards a card rendered without section filtering.
        return null;
    }

    return (
        <TouchableOpacity activeOpacity={0.8} onPress={handlePress} className="w-40 mr-4">
            <View className="w-40 h-40 rounded-xl overflow-hidden bg-secondary/30 shadow-lg">
                <PlaylistArtwork thumbnailUrl={coverImages} />
            </View>
            <View className="mt-3 px-1 h-9">
                <Text numberOfLines={1} className="text-sm text-foreground leading-tight font-display">
                    {data.title}
                </Text>
            </View>
        </TouchableOpacity>
    );
});

MixCard.displayName = 'MixCard';

export default MixCard;
