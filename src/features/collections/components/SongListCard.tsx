import React, { useCallback, useRef, useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Image } from 'expo-image';
import { EllipsisVertical, Mic2, Play, SkipForward, ListMusic, Share2, Trash2 } from 'lucide-react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import * as Haptics from 'expo-haptics';
import { CollectionTrack } from '../types';
import { AnimatedPressable } from '@/components/AnimatedPressable';
import { cn } from '@/lib/utils';
import AudioWave from '@/components/AudioWave';
import { usePlaybackStore } from '@/features/playback';
import type { PlaySongDto } from '@/features/playback/types';
import { useBottomSheet } from '@/features/drawer';
import { OptionsDrawer } from '@/features/drawer/components/OptionsDrawer';
import { shareSong } from '@/features/song/utils/shareSong';
import { pickShareIdentity } from '@/features/song/utils/shareLink';
import { getListArtworkUrl } from '@/features/search/utils/artwork';

const areEqual = (prev: SongListCardProps, next: SongListCardProps) =>
    prev.track.id === next.track.id &&
    prev.track.title === next.track.title &&
    prev.track.artist === next.track.artist &&
    prev.track.artwork === next.track.artwork &&
    prev.track.duration === next.track.duration &&
    prev.isActive === next.isActive &&
    prev.hideShare === next.hideShare &&
    prev.trackNumber === next.trackNumber &&
    prev.showArtwork === next.showArtwork &&
    prev.onPress === next.onPress &&
    prev.onPlayNext === next.onPlayNext &&
    prev.onAddToQueue === next.onAddToQueue &&
    prev.onRemove === next.onRemove;

interface SongListCardProps {
    track: CollectionTrack;
    onPress?: (track: CollectionTrack) => void;
    /** Stable queue handlers owned by the screen — rows never call usePlayer(). */
    onPlayNext?: (payload: PlaySongDto) => void;
    onAddToQueue?: (payload: PlaySongDto) => void;
    isActive?: boolean;
    /** Personalised mixes: rows expose no Share action. */
    hideShare?: boolean;
    onRemove?: (track: CollectionTrack) => void;
    /** Album rows show their position instead of the repeated cover art. */
    trackNumber?: number;
    /** False for albums (track-number column instead); defaults to true. */
    showArtwork?: boolean;
}

// Only the active row mounts this, so non-active rows never subscribe to
// playback-status changes.
function ActiveAudioWave() {
    const isPlaying = usePlaybackStore((s) => s.status === 'playing');
    return (
        <AudioWave
            isPlaying={isPlaying}
            barColor="#FCD34D"
            barWidth={2}
            maxHeight={16}
            minHeight={2}
        />
    );
}

const SongListCard = React.memo(({ track, onPress, onPlayNext, onAddToQueue, isActive = false, hideShare = false, onRemove, trackNumber, showArtwork = true }: SongListCardProps) => {
    const { open, close } = useBottomSheet();

    // Latest Ref Pattern to avoid unnecessary re-renders
    const onPressRef = useRef(onPress);
    useEffect(() => {
        onPressRef.current = onPress;
    });

    const handlePress = useCallback(() => {
        onPressRef.current?.(track);
    }, [track]);

    // Queue payload: backend rows resolve by songId (track.id is the server
    // UUID there, and the backend's externalId path is iTunes-origin lookup —
    // a UUID in externalId would resolve as a bogus new external song).
    // Mix rows without a songId resolve by youtubeId/trackKey — never as
    // externalId. Remote rows send their iTunes id as externalId, like
    // search rows.
    const queuePayload = useMemo(() => {
        if (track.songId) return { songId: track.songId };
        const seconds = typeof track.duration === 'string' ? parseInt(track.duration, 10) : track.duration;
        const base = {
            trackName: track.title,
            artistName: track.artist,
            image: track.artwork,
            duration: Number.isFinite(seconds) && seconds > 0 ? seconds : undefined,
        };
        if (track.youtubeId) return { ...base, youtubeId: track.youtubeId };
        if (track.trackKey) return { ...base, trackKey: track.trackKey };
        return { ...base, externalId: track.externalId ?? track.id };
    }, [track]);

    const handlePlayNext = useCallback(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        onPlayNext?.(queuePayload);
    }, [onPlayNext, queuePayload]);

    const handleAddToQueue = useCallback(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        onAddToQueue?.(queuePayload);
    }, [onAddToQueue, queuePayload]);

    // Shareable external identity: youtubeId wins (backend rows), else the
    // iTunes id (remote rows carry it; backend rows fall back to it). The
    // server UUID (`id`/`songId` on backend rows) is never shared. Memoized
    // on the id fields so the actions memo below stays stable.
    const shareTarget = useMemo(
        () => pickShareIdentity({
            youtubeId: track.youtubeId,
            externalId: track.externalId,
        }),
        [track.youtubeId, track.externalId],
    );

    const handleRemove = useCallback(() => {
        close();
        onRemove?.(track);
    }, [close, onRemove, track]);

    const actions = useMemo(() => {
        if (!onPressRef.current) return [];

        const items = [
            {
                label: 'Play',
                icon: <Icon as={Play} size={18} className="mr-2" />,
                onPress: () => {
                    handlePress();
                    close();
                },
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
            ...(shareTarget && !hideShare ? [
                {
                    label: 'Share',
                    icon: <Icon as={Share2} size={18} className="mr-2" />,
                    onPress: () => {
                        shareSong({ ...shareTarget, trackName: track.title });
                        close();
                    },
                },
            ] : []),
        ];

        // Only backend tracks (songId = server UUID) can be removed from a playlist.
        if (onRemove && track.songId) {
            items.push({
                label: 'Remove from playlist',
                icon: <Icon as={Trash2} size={18} className="mr-2" />,
                onPress: handleRemove,
            });
        }

        return items;
    }, [handlePress, handlePlayNext, handleAddToQueue, onPlayNext, onAddToQueue, handleRemove, onRemove, track.title, track.songId, shareTarget, hideShare, close]);

    const handleOpenOptions = useCallback(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });

        requestAnimationFrame(() => {
            open(
                <OptionsDrawer
                    image={track.artwork}
                    title={track.title}
                    subtitle={track.artist}
                    actions={actions}
                />
            );
        });
    }, [actions, open, track.artwork, track.artist, track.title]);

    const durationSeconds = typeof track.duration === 'string'
        ? parseInt(track.duration, 10)
        : track.duration;
    const durationLabel = Number.isFinite(durationSeconds) && durationSeconds > 0
        ? `${Math.floor(durationSeconds / 60)}:${String(Math.floor(durationSeconds % 60)).padStart(2, '0')}`
        : null;

    return (
        <View className="w-full relative overflow-hidden" style={{ height: 64 }}>
            <AnimatedPressable
                onPress={() => onPress?.(track)}
                onLongPress={handleOpenOptions}
                scaleTo={0.98}
                feedback="timing"
                pressedOpacity={0.7}
                delayPressIn={80}
                pressableStyle={{ flexDirection: 'row', alignItems: 'center', height: 64 }}
            >
                {/* Album rows: track number instead of the repeated cover */}
                {!showArtwork && trackNumber !== undefined ? (
                    <View className="w-11 ml-3 mr-1 items-center justify-center">
                        <Text
                            className={cn(
                                'text-sm font-heading-medium',
                                isActive ? 'text-amber-300' : 'text-muted-foreground',
                            )}
                            style={{ fontVariant: ['tabular-nums'] }}
                        >
                            {trackNumber}
                        </Text>
                    </View>
                ) : showArtwork ? (
                    <View className="w-12 h-12 bg-secondary/50 overflow-hidden ml-4 mr-3 rounded-md">
                        {track.artwork ? (
                            <Image
                                source={{ uri: getListArtworkUrl(track.artwork) ?? track.artwork }}
                                style={{ width: '100%', height: '100%' }}
                                contentFit="cover"
                                transition={0}
                                cachePolicy="memory-disk"
                                recyclingKey={track.id}
                            />
                        ) : (
                            <View className="flex-1 items-center justify-center">
                                <Mic2 size={20} color="#9ca3af" />
                            </View>
                        )}
                    </View>
                ) : null}

                {/* Text */}
                <View className="flex-1 justify-center mr-2 py-2">
                    {/* <Text numberOfLines={1} className="text-base text-foreground font-display">
                        {track.title}
                    </Text> */}
                    <View className="min-w-0 flex-row items-end gap-2">
                        {isActive && <ActiveAudioWave />}
                        <Text
                            numberOfLines={1}
                            className={cn(
                                "min-w-0 flex-1 text-[15px] font-display leading-5",
                                isActive ? "text-amber-300" : "text-foreground",
                            )}
                        >
                            {track.title}
                        </Text>
                    </View>
                    <Text numberOfLines={1} className="text-[13px] text-muted-foreground mt-0.5">
                        {track.artist}
                    </Text>
                </View>

                {durationLabel ? (
                    <Text
                        className="text-xs text-muted-foreground/70 mr-1"
                        style={{ fontVariant: ['tabular-nums'] }}
                    >
                        {durationLabel}
                    </Text>
                ) : null}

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
            </AnimatedPressable>
        </View>
    );
}, areEqual);

SongListCard.displayName = 'SongListCard';

export default SongListCard;
