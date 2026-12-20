import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { View, Pressable, Platform } from 'react-native';
import { Text } from '@/components/ui/text';
import { Image } from 'expo-image';
import { EllipsisVertical, Play, ListMusic, Mic2, SkipForward, Share2 } from 'lucide-react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { CleanedSearchResult } from '@/features/search/types';
import { buildPlayPayload } from '@/features/search/utils/playPayload';
import { getListArtworkUrl } from '@/features/search/utils/artwork';
import type { PlaySongMetadata } from '@/features/playback/types';
import * as Haptics from 'expo-haptics';
import { useBottomSheet } from '@/features/drawer';
import { OptionsDrawer } from '@/features/drawer/components/OptionsDrawer';
import { shareSong } from '@/features/song/utils/shareSong';
import { pickShareIdentity } from '@/features/song/utils/shareLink';

// ─── Module-level constants ────────────────────────────────────────────────────
const ANDROID_RIPPLE = { color: 'rgba(255,255,255,0.08)', borderless: false } as const;

const areEqual = (prev: ArtistSongRowProps, next: ArtistSongRowProps) =>
    prev.song.id === next.song.id &&
    prev.song.title === next.song.title &&
    prev.song.artist === next.song.artist &&
    prev.song.album === next.song.album &&
    prev.song.artwork === next.song.artwork;

interface ArtistSongRowProps {
    song: CleanedSearchResult;
    onPress: (song: CleanedSearchResult) => void;
    onPlayNext: (payload: PlaySongMetadata) => void;
    onAddToQueue: (payload: PlaySongMetadata) => void;
}

// Top-song row for the Artist page. Same 64px geometry and drawer as the
// search rows, but deliberately gesture-free: rows live inside a horizontal
// pager, so swipe actions would fight the pager. Rows never call usePlayer()
// themselves — the screen passes stable callbacks.
const ArtistSongRow = React.memo(({ song, onPress, onPlayNext, onAddToQueue }: ArtistSongRowProps) => {
    const { open, close } = useBottomSheet();

    // Latest Ref Pattern: the memoized row never re-renders on parent
    // callbacks while never calling a stale onPress.
    const onPressRef = useRef(onPress);

    useEffect(() => {
        onPressRef.current = onPress;
    });

    const handlePress = useCallback(() => {
        onPressRef.current(song);
    }, [song]);

    // One payload per row: plain data, also reused by the drawer actions.
    const playPayload = useMemo(() => buildPlayPayload(song), [song]);

    const handlePlayNext = useCallback(async () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        await onPlayNext(playPayload);
    }, [onPlayNext, playPayload]);

    const handleAddToQueue = useCallback(async () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        await onAddToQueue(playPayload);
    }, [onAddToQueue, playPayload]);

    const handleOpenOptions = useCallback(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });

        // Top songs are iTunes rows, identified by external track id; a
        // youtubeId joins only if a producer resolved one (the picker then
        // shares source=ytm with the preview-only `it`). Today these rows
        // carry no youtubeId, so they share plain source=itunes links.
        const shareTarget = pickShareIdentity({
            youtubeId: song.youtubeId,
            externalId: song.id,
        });

        const currentActions = [
            {
                label: 'Play',
                icon: <Icon as={Play} size={18} className="mr-2" />,
                onPress: handlePress,
            },
            {
                label: 'Play Next',
                icon: <Icon as={SkipForward} size={18} className="mr-2" />,
                onPress: () => {
                    handlePlayNext();
                    close();
                },
            },
            {
                label: 'Add to Queue',
                icon: <Icon as={ListMusic} size={18} className="mr-2" />,
                onPress: () => {
                    handleAddToQueue();
                    close();
                },
            },
            ...(shareTarget ? [
                {
                    label: 'Share',
                    icon: <Icon as={Share2} size={18} className="mr-2" />,
                    onPress: () => {
                        shareSong({ ...shareTarget, trackName: song.title });
                        close();
                    },
                },
            ] : []),
        ];

        requestAnimationFrame(() => {
            open(
                <OptionsDrawer
                    image={song.artwork}
                    title={song.title}
                    subtitle={song.artist}
                    actions={currentActions}
                />
            );
        });
    }, [open, close, handlePress, handlePlayNext, handleAddToQueue, song]);

    const subtitle = song.album ? `${song.artist} • ${song.album}` : song.artist;

    return (
        <View className="w-full" style={{ height: 64 }}>
            <Pressable
                onPress={handlePress}
                onLongPress={handleOpenOptions}
                accessible
                accessibilityRole="button"
                accessibilityLabel={`Play ${song.title}`}
                android_ripple={Platform.OS === 'android' ? ANDROID_RIPPLE : undefined}
                className="flex-row items-center"
                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
                {/* Artwork */}
                <View className="w-12 h-12 bg-secondary/50 overflow-hidden ml-4 mr-3 rounded-md">
                    {song.artwork ? (
                        <Image
                            source={{ uri: getListArtworkUrl(song.artwork) }}
                            recyclingKey={song.id}
                            style={{ width: '100%', height: '100%' }}
                            contentFit="cover"
                            transition={0}
                            cachePolicy="memory-disk"
                        />
                    ) : (
                        <View className="flex-1 items-center justify-center">
                            <Mic2 size={20} color="#9ca3af" />
                        </View>
                    )}
                </View>

                {/* Text */}
                <View className="flex-1 justify-center mr-2 py-2">
                    <Text numberOfLines={1} className="text-base text-foreground font-display">
                        {song.title}
                    </Text>
                    <Text numberOfLines={1} className="text-sm text-muted-foreground mt-0.5">
                        {subtitle}
                    </Text>
                </View>

                {/* More options */}
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 rounded-full mr-1"
                    onPress={(e) => {
                        e.stopPropagation?.();
                        handleOpenOptions();
                    }}
                >
                    <Icon as={EllipsisVertical} className="text-muted-foreground" size={20} />
                </Button>
            </Pressable>
        </View>
    );
}, areEqual);

ArtistSongRow.displayName = 'ArtistSongRow';

export default ArtistSongRow;
