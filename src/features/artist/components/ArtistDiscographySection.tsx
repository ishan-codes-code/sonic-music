import React, { useCallback } from 'react';
import { View, FlatList, Pressable } from 'react-native';
import { Text } from '@/components/ui/text';
import { Image } from 'expo-image';
import { Disc3 } from 'lucide-react-native';
import type { ArtistRelease, ReleaseKind } from '../types';

const CARD_STRIDE = 176; // w-40 (160) + mr-4 (16)
const LIST_PADDING = 16;

const KIND_LABEL: Record<ReleaseKind, string> = {
    album: 'Album',
    ep: 'EP',
    single: 'Single',
};

interface ArtistDiscographySectionProps {
    releases: readonly ArtistRelease[];
    onReleasePress: (release: ArtistRelease) => void;
}

interface ReleaseCardProps {
    release: ArtistRelease;
    onPress: (release: ArtistRelease) => void;
}

const ReleaseCard = React.memo(({ release, onPress }: ReleaseCardProps) => {
    const handlePress = useCallback(() => onPress(release), [onPress, release]);
    const subtitle = release.year ? `${release.year} • ${KIND_LABEL[release.kind]}` : KIND_LABEL[release.kind];

    return (
        <Pressable
            onPress={handlePress}
            accessible
            accessibilityRole="button"
            accessibilityLabel={`Open ${release.title}`}
            className="w-40 mr-4"
            style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
        >
            <View className="w-40 h-40 rounded-xl bg-secondary/50 overflow-hidden">
                {release.artwork ? (
                    <Image
                        source={{ uri: release.artwork }}
                        recyclingKey={release.id}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="cover"
                        transition={0}
                        cachePolicy="memory-disk"
                    />
                ) : (
                    <View className="flex-1 items-center justify-center">
                        <Disc3 size={32} color="#9ca3af" />
                    </View>
                )}
            </View>
            <Text numberOfLines={1} className="text-sm text-foreground font-display mt-2">
                {release.title || 'Unknown Release'}
            </Text>
            <Text numberOfLines={1} className="text-xs text-muted-foreground mt-0.5">
                {subtitle}
            </Text>
        </Pressable>
    );
});

ReleaseCard.displayName = 'ReleaseCard';

function ArtistDiscographySection({ releases, onReleasePress }: ArtistDiscographySectionProps) {
    const keyExtractor = useCallback((item: ArtistRelease) => item.id, []);

    const getItemLayout = useCallback(
        (_: unknown, index: number) => ({
            length: CARD_STRIDE,
            offset: LIST_PADDING + CARD_STRIDE * index,
            index,
        }),
        [],
    );

    const renderItem = useCallback(
        ({ item }: { item: ArtistRelease }) => <ReleaseCard release={item} onPress={onReleasePress} />,
        [onReleasePress],
    );

    if (releases.length === 0) return null;

    return (
        <View className="pt-6">
            <Text className="text-xl font-display text-foreground px-4 mb-3">Discography</Text>
            <FlatList
                data={releases}
                horizontal
                showsHorizontalScrollIndicator={false}
                keyExtractor={keyExtractor}
                renderItem={renderItem}
                getItemLayout={getItemLayout}
                contentContainerStyle={{ paddingHorizontal: 16 }}
                initialNumToRender={3}
                windowSize={5}
                removeClippedSubviews={false}
            />
        </View>
    );
}

export default React.memo(ArtistDiscographySection);
