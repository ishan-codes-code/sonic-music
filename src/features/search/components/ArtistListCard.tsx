import React, { useCallback, useEffect, useRef } from 'react';
import { View, Pressable, Platform } from 'react-native';
import { Text } from '@/components/ui/text';
import { Image } from 'expo-image';
import { User, X } from 'lucide-react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { CleanedSearchResult } from '../types';
import { getListArtworkUrl } from '../utils/artwork';

// ─── Module-level constants ────────────────────────────────────────────────────
const ANDROID_RIPPLE = { color: 'rgba(255,255,255,0.08)', borderless: false } as const;

const areEqual = (prev: ArtistListCardProps, next: ArtistListCardProps) =>
    prev.artist.id === next.artist.id &&
    prev.artist.title === next.artist.title &&
    prev.artist.genre === next.artist.genre &&
    prev.artist.artwork === next.artist.artwork &&
    Boolean(prev.onRemove) === Boolean(next.onRemove);

interface ArtistListCardProps {
    artist: CleanedSearchResult;
    onPress: (artist: CleanedSearchResult) => void;
    /** Optional ghost X (Recents rows): removes the row without opening it. */
    onRemove?: () => void;
}

// Artist rows for iTunes artist discovery. A tap opens the Artist page — a
// plain Pressable with no swipe gestures, queue actions, or drawer. Row
// geometry (64px) matches the song/album rows so the list's getItemLayout
// stays accurate. The artwork branch is ready for a future enrichment that
// fills artist images; iTunes musicArtist search omits them today.
const ArtistListCard = React.memo(({ artist, onPress, onRemove }: ArtistListCardProps) => {
    // Latest Ref Pattern so the memoized row never re-renders on parent
    // callbacks while never calling a stale handler.
    const onPressRef = useRef(onPress);
    const onRemoveRef = useRef(onRemove);

    useEffect(() => {
        onPressRef.current = onPress;
        onRemoveRef.current = onRemove;
    });

    const handlePress = useCallback(() => {
        onPressRef.current(artist);
    }, [artist]);

    const handleRemove = useCallback(() => {
        onRemoveRef.current?.();
    }, []);

    const subtitle = ['Artist', artist.genre]
        .filter((part) => part && part.length > 0)
        .join(' • ');

    return (
        <View className="w-full flex-row items-center" style={{ height: 64 }}>
            <Pressable
                onPress={handlePress}
                accessible
                accessibilityRole="button"
                accessibilityLabel={`Open artist ${artist.title}`}
                android_ripple={Platform.OS === 'android' ? ANDROID_RIPPLE : undefined}
                className="flex-1 flex-row items-center"
                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
                {/* Avatar */}
                <View className="w-12 h-12 rounded-full bg-secondary/50 items-center justify-center ml-4 mr-3 overflow-hidden">
                    {artist.artwork ? (
                        <Image
                            source={{ uri: getListArtworkUrl(artist.artwork) }}
                            recyclingKey={artist.id}
                            style={{ width: '100%', height: '100%' }}
                            contentFit="cover"
                            transition={0}
                            cachePolicy="memory-disk"
                        />
                    ) : (
                        <User size={20} color="#9ca3af" />
                    )}
                </View>

                {/* Text */}
                <View className={`flex-1 justify-center py-2 ${onRemove ? 'mr-2' : 'mr-4'}`}>
                    <Text numberOfLines={1} className="text-base text-foreground font-display">
                        {artist.title || 'Unknown Artist'}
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
                    accessibilityLabel={`Remove ${artist.title} from recents`}
                >
                    <Icon as={X} size={20} className="text-muted-foreground" />
                </Button>
            )}
        </View>
    );
}, areEqual);

ArtistListCard.displayName = 'ArtistListCard';

export default ArtistListCard;
