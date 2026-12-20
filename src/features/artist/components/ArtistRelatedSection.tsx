import React, { useCallback } from 'react';
import { View, FlatList, Pressable } from 'react-native';
import { Text } from '@/components/ui/text';
import { Image } from 'expo-image';
import { User } from 'lucide-react-native';
import type { DeezerRelatedArtist } from '../types';

const CARD_STRIDE = 128; // w-28 (112) + mr-4 (16)
const LIST_PADDING = 16;

interface ArtistRelatedSectionProps {
    related: readonly DeezerRelatedArtist[];
    onArtistPress: (artist: DeezerRelatedArtist) => void;
}

interface RelatedCardProps {
    artist: DeezerRelatedArtist;
    onPress: (artist: DeezerRelatedArtist) => void;
}

const RelatedCard = React.memo(({ artist, onPress }: RelatedCardProps) => {
    const handlePress = useCallback(() => onPress(artist), [onPress, artist]);

    return (
        <Pressable
            onPress={handlePress}
            accessible
            accessibilityRole="button"
            accessibilityLabel={`Open artist ${artist.name}`}
            className="w-28 mr-4 items-center"
            style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
        >
            <View className="w-28 h-28 rounded-full bg-secondary/50 items-center justify-center overflow-hidden">
                {artist.image ? (
                    <Image
                        source={{ uri: artist.image }}
                        recyclingKey={String(artist.id)}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="cover"
                        transition={0}
                        cachePolicy="memory-disk"
                    />
                ) : (
                    <User size={32} color="#9ca3af" />
                )}
            </View>
            <Text numberOfLines={2} className="text-sm font-display text-foreground text-center mt-2">
                {artist.name}
            </Text>
        </Pressable>
    );
});

RelatedCard.displayName = 'RelatedCard';

// Rendered only when Deezer enrichment returned >= 1 related artist — the
// screen hides this section entirely when Deezer fails or misses.
function ArtistRelatedSection({ related, onArtistPress }: ArtistRelatedSectionProps) {
    const keyExtractor = useCallback((item: DeezerRelatedArtist) => String(item.id), []);

    const getItemLayout = useCallback(
        (_: unknown, index: number) => ({
            length: CARD_STRIDE,
            offset: LIST_PADDING + CARD_STRIDE * index,
            index,
        }),
        [],
    );

    const renderItem = useCallback(
        ({ item }: { item: DeezerRelatedArtist }) => <RelatedCard artist={item} onPress={onArtistPress} />,
        [onArtistPress],
    );

    if (related.length === 0) return null;

    return (
        <View className="pt-6">
            <Text className="text-xl font-display text-foreground px-4 mb-3">Fans Also Like</Text>
            <FlatList
                data={related}
                horizontal
                showsHorizontalScrollIndicator={false}
                keyExtractor={keyExtractor}
                renderItem={renderItem}
                getItemLayout={getItemLayout}
                contentContainerStyle={{ paddingHorizontal: 16 }}
                initialNumToRender={4}
                windowSize={5}
                removeClippedSubviews={false}
            />
        </View>
    );
}

export default React.memo(ArtistRelatedSection);
