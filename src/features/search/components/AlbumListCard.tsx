import React, { useCallback, useEffect, useRef } from 'react';
import { View, Pressable, Platform } from 'react-native';
import { Text } from '@/components/ui/text';
import { Image } from 'expo-image';
import { Disc3, X } from 'lucide-react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { CleanedSearchResult } from '../types';
import { getListArtworkUrl } from '../utils/artwork';

// ─── Module-level constants ────────────────────────────────────────────────────
const ANDROID_RIPPLE = { color: 'rgba(255,255,255,0.08)', borderless: false } as const;

const areEqual = (prev: AlbumListCardProps, next: AlbumListCardProps) =>
    prev.album.id === next.album.id &&
    prev.album.title === next.album.title &&
    prev.album.artist === next.album.artist &&
    prev.album.artwork === next.album.artwork &&
    Boolean(prev.onRemove) === Boolean(next.onRemove);

interface AlbumListCardProps {
    album: CleanedSearchResult;
    onPress: (album: CleanedSearchResult) => void;
    /** Optional ghost X (Recents rows): removes the row without opening it. */
    onRemove?: () => void;
}

// Album rows for iTunes album search. Deliberately separate from
// RemoteSongListCard: no swipe gestures, no queue actions, no options
// drawer — a tap opens the album. Row geometry (64px, 48px artwork) matches
// the song rows so the list's getItemLayout stays accurate.
const AlbumListCard = React.memo(({ album, onPress, onRemove }: AlbumListCardProps) => {
    // Latest Ref Pattern so the memoized row never re-renders on parent
    // callbacks while never calling a stale handler.
    const onPressRef = useRef(onPress);
    const onRemoveRef = useRef(onRemove);

    useEffect(() => {
        onPressRef.current = onPress;
        onRemoveRef.current = onRemove;
    });

    const handlePress = useCallback(() => {
        onPressRef.current(album);
    }, [album]);

    const handleRemove = useCallback(() => {
        onRemoveRef.current?.();
    }, []);

    const subtitle = ['Album', album.artist, album.year]
        .filter((part) => part && part.length > 0)
        .join(' • ');

    return (
        <View className="w-full flex-row items-center" style={{ height: 64 }}>
            <Pressable
                onPress={handlePress}
                accessible
                accessibilityRole="button"
                accessibilityLabel={`Open album ${album.title}`}
                android_ripple={Platform.OS === 'android' ? ANDROID_RIPPLE : undefined}
                className="flex-1 flex-row items-center"
                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
                {/* Artwork */}
                <View className="w-12 h-12 bg-secondary/50 overflow-hidden ml-4 mr-3 rounded-md">
                    {album.artwork ? (
                        <Image
                            source={{ uri: getListArtworkUrl(album.artwork) }}
                            recyclingKey={album.id}
                            style={{ width: '100%', height: '100%' }}
                            contentFit="cover"
                            transition={0}
                            cachePolicy="memory-disk"
                        />
                    ) : (
                        <View className="flex-1 items-center justify-center">
                            <Disc3 size={20} color="#9ca3af" />
                        </View>
                    )}
                </View>

                {/* Text */}
                <View className={`flex-1 justify-center py-2 ${onRemove ? 'mr-2' : 'mr-4'}`}>
                    <Text numberOfLines={1} className="text-base text-foreground font-display">
                        {album.title || 'Unknown Album'}
                    </Text>
                    <Text numberOfLines={1} className="text-sm text-muted-foreground mt-0.5">
                        {subtitle}
                    </Text>
                </View>
            </Pressable>

            {onRemove && (
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 rounded-full mr-1"
                    onPress={handleRemove}
                    accessibilityLabel={`Remove ${album.title} from recents`}
                >
                    <Icon as={X} size={20} className="text-muted-foreground" />
                </Button>
            )}
        </View>
    );
}, areEqual);

AlbumListCard.displayName = 'AlbumListCard';

export default AlbumListCard;
