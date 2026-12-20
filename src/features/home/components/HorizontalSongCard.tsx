import React, { useCallback, useRef, useEffect, useMemo } from 'react';
import { View, TouchableOpacity, ViewStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import { Image } from 'expo-image';
import { CleanedSearchResult } from '@/features/search/types';
import { buildPlayPayload } from '@/features/search/utils/playPayload';
import { Play, SkipForward, ListMusic, Share2 } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import { useBottomSheet } from '@/features/drawer';
import { OptionsDrawer } from '@/features/drawer/components/OptionsDrawer';
import type { PlaySongMetadata } from '@/features/playback/types';
import { shareSong } from '@/features/song/utils/shareSong';
import { pickShareIdentity } from '@/features/song/utils/shareLink';
import { SHARE_LINK_BASE } from '@/lib/shareLinkBase';
import { shareLinkOnly } from '@/lib/shareLink';
import { toastImperative } from '@/features/Toast/utils/toastSingleton';
import * as Haptics from 'expo-haptics';

/** Card width (w-40 = 160) + right margin (mr-4 = 16): the horizontal stride. */
export const HORIZONTAL_CARD_STRIDE = 176;

export const horizontalCardGetItemLayout = (_: unknown, index: number) => ({
    length: HORIZONTAL_CARD_STRIDE,
    offset: HORIZONTAL_CARD_STRIDE * index,
    index,
});

interface HorizontalSongCardProps {
    song: CleanedSearchResult;
    onPress?: (song: CleanedSearchResult) => void;
    /** Stable queue handlers owned by the screen — cards never call usePlayer(). */
    onPlayNext?: (payload: PlaySongMetadata) => void;
    onAddToQueue?: (payload: PlaySongMetadata) => void;
    style?: ViewStyle;
}

const HorizontalSongCard = React.memo(({ song, onPress, onPlayNext, onAddToQueue, style }: HorizontalSongCardProps) => {
    const { open, close } = useBottomSheet();

    const onPressRef = useRef(onPress);
    useEffect(() => {
        onPressRef.current = onPress;
    });

    const handlePress = useCallback(() => {
        onPressRef.current?.(song);
    }, [song]);

    const handlePlayNext = useCallback(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        onPlayNext?.(buildPlayPayload(song));
    }, [onPlayNext, song]);

    const handleAddToQueue = useCallback(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        onAddToQueue?.(buildPlayPayload(song));
    }, [onAddToQueue, song]);

    const actions = useMemo(() => {
        if (!onPressRef.current) return [];

        if (song.type === 'album') {
            // Albums — only show share; full collection actions are in CollectionScreen
            return [
                {
                    label: 'Share Album',
                    icon: <Icon as={Share2} size={18} className="mr-2" />,
                    onPress: () => {
                        try {
                            const url = `${SHARE_LINK_BASE}/collections/${song.id}?isRemote=true`;
                            shareLinkOnly({ url, title: song.title }).catch(() => { });
                        } catch {
                            toastImperative.show({
                                type: 'error',
                                text1: 'Something went wrong',
                                visibilityTime: 4000,
                            });
                        }
                        close();
                    },
                },
            ];
        }

        // Songs — full set of actions. YTM rows share their video id (their
        // `song.id` is that video id, never an iTunes id); other rows share
        // their iTunes track id and carry a youtubeId only if a producer
        // resolved one. Cleaned rows hold a single identity today, so the
        // preview-only `it` appears only if a row ever holds both.
        // No usable external id → no Share action.
        const shareTarget = pickShareIdentity({
            youtubeId: song.source === 'ytm' ? song.youtubeId ?? song.id : song.youtubeId,
            externalId: song.source === 'ytm' ? undefined : song.id,
        });
        return [
            {
                label: 'Play',
                icon: <Icon as={Play} size={18} className="mr-2" />,
                onPress: handlePress,
            },
            ...(onPlayNext ? [{
                label: 'Play Next',
                icon: <Icon as={SkipForward} size={18} className="mr-2" />,
                onPress: () => {
                    handlePlayNext();
                    close();
                },
            }] : []),
            ...(onAddToQueue ? [{
                label: 'Add to Queue',
                icon: <Icon as={ListMusic} size={18} className="mr-2" />,
                onPress: () => {
                    handleAddToQueue();
                    close();
                },
            }] : []),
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
    }, [handlePress, handlePlayNext, handleAddToQueue, onPlayNext, onAddToQueue, close, song.id, song.title, song.type, song.source, song.youtubeId]);

    const handleLongPress = useCallback(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        requestAnimationFrame(() => {
            open(
                <OptionsDrawer
                    image={song.artwork}
                    title={song.title}
                    subtitle={song.artist}
                    actions={actions}
                />
            );
        });
    }, [actions, open, song.artwork, song.artist, song.title]);

    return (
        <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => onPress?.(song)}
            onLongPress={handleLongPress}
            delayLongPress={400}
            style={style}
            className="w-40 mr-4"
        >
            <View className="w-40 h-40 rounded-xl overflow-hidden bg-secondary/30 shadow-lg">
                {song.artwork ? (
                    <Image
                        source={{ uri: song.artwork }}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="cover"
                        transition={200}
                        cachePolicy="memory-disk"
                    />
                ) : (
                    <View className="flex-1 items-center justify-center bg-indigo-500/20">
                        <Text className="text-indigo-400 font-bold">SONIC MUSIC</Text>
                    </View>
                )}
            </View>

            <View className="mt-3 px-1">
                <Text
                    numberOfLines={1}
                    className="text-sm text-foreground leading-tight font-display"
                >
                    {song.title}
                </Text>
                <Text
                    numberOfLines={1}
                    className="text-xs text-muted-foreground mt-1"
                >
                    {song.type.charAt(0).toUpperCase() + song.type.slice(1)} • {song.artist}
                </Text>
            </View>
        </TouchableOpacity>
    );
});

HorizontalSongCard.displayName = 'HorizontalSongCard';

export default HorizontalSongCard;