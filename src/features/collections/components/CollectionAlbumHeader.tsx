import React, { useMemo } from 'react';
import { View, Dimensions, ActivityIndicator } from 'react-native';
import { Text } from '@/components/ui/text';
import { Collection } from '../types';
import { Play, Pause, Share2, Shuffle, EllipsisVertical } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import { AnimatedPressable } from '@/components/AnimatedPressable';
import { PlaylistArtwork } from '@/features/library';
import { usePlaybackStore } from '@/features/playback/store/usePlaybackStore';
import { usePlayer } from '@/features/playback';
import { cn } from '@/lib/utils';
import type { PlaybackStatus } from '@/features/playback/types';

const { width } = Dimensions.get('window');
const HEADER_IMAGE_SIZE = Math.round(width * 0.54);

interface CollectionHeaderProps {
    collection: Collection;
    onPlay?: () => void;
    /** Play/Pause/Resume toggle owned by the screen (also drives the sticky header). */
    onTogglePlay?: () => void;
    isThisLoaded?: boolean;
    playbackStatus?: PlaybackStatus;
    /** Favorites heart tile (screen-computed via isFavoritesPlaylist). */
    isFavorite?: boolean;
    onMorePress?: () => void;
    /** Playlist share press (same decision as the More-drawer Share item). */
    onSharePress: () => void;
    /** False outside shareable collections (mixes): no Share button. */
    canShare: boolean;
}

export const CollectionAlbumHeader = React.memo(({ collection, onPlay, onTogglePlay, isThisLoaded = false, playbackStatus, isFavorite = false, onMorePress, onSharePress, canShare }: CollectionHeaderProps) => {
    const releaseYear = collection.releaseDate
        ? new Date(collection.releaseDate).getFullYear()
        : null;
    const hasReleaseYear = releaseYear !== null && !Number.isNaN(releaseYear);

    const artworkUrl = useMemo(() => {
        if (!collection.artwork) return undefined;
        if (Array.isArray(collection.artwork)) {
            return collection.artwork;
        }
        return [collection.artwork];
    }, [collection.artwork]);

    // Shared shuffle setting (same toggle as the queue drawer button).
    const shuffleEnabled = usePlaybackStore(s => s.shuffleEnabled);
    const { toggleShuffle } = usePlayer();

    const description = collection.description?.trim() ? collection.description.trim() : null;
    const eyebrow = collection.isMix
        ? 'MIX'
        : collection.type === 'playlist'
            ? 'PLAYLIST'
            : 'ALBUM';
    const showVisibilityPill = !collection.isMix
        && collection.type === 'playlist'
        && !collection.isRemote;

    const metaParts: { label: string; strong?: boolean }[] = [];
    if (collection.artist?.trim()) {
        metaParts.push({ label: collection.artist.trim(), strong: true });
    }
    metaParts.push({
        label: `${collection.tracks.length} ${collection.tracks.length === 1 ? 'song' : 'songs'}`,
    });
    if (hasReleaseYear) {
        metaParts.push({ label: String(releaseYear) });
    }
    if (collection.type === 'album' && collection.genre?.trim()) {
        metaParts.push({ label: collection.genre.trim() });
    }

    const isEmpty = collection.tracks.length === 0;
    const isBusy = isThisLoaded && playbackStatus === 'loading';
    const isPlayingNow = isThisLoaded && playbackStatus === 'playing';
    const pillDisabled = isEmpty || isBusy;
    const pillLabel = isBusy
        ? 'Loading'
        : isPlayingNow
            ? 'Pause'
            : isThisLoaded && playbackStatus === 'paused'
                ? 'Resume'
                : 'Play';
    const PillIcon = isPlayingNow ? Pause : Play;

    return (
        <View className="items-center px-5 pt-3 pb-6">
            {/* ── Artwork (visible on frame 1 — no deferred entrance) ──── */}
            <View
                className="rounded-2xl overflow-hidden border border-white/10 bg-secondary/40"
                style={{
                    width: HEADER_IMAGE_SIZE,
                    height: HEADER_IMAGE_SIZE,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 10 },
                    shadowOpacity: 0.45,
                    shadowRadius: 18,
                    elevation: 14,
                }}
            >
                <PlaylistArtwork
                    thumbnailUrl={artworkUrl}
                    isFavorite={isFavorite}
                    isSystem={collection.isSystem}
                    size={HEADER_IMAGE_SIZE}
                />
            </View>

            {/* ── Meta ─────────────────────────────────────────────────── */}
            <View className="mt-6 w-full items-start">
                <View className="flex-row items-center gap-2 mb-1.5">
                    <Text className="text-[10px] font-heading tracking-[2px] text-muted-foreground">
                        {eyebrow}
                    </Text>
                    {showVisibilityPill && (
                        <View
                            className={cn(
                                'rounded-full border px-2 py-0.5',
                                collection.isPublic
                                    ? 'bg-amber-300/10 border-amber-300/20'
                                    : 'bg-white/5 border-white/10',
                            )}
                        >
                            <Text
                                className={cn(
                                    'text-[9px] font-heading tracking-wider',
                                    collection.isPublic ? 'text-amber-300' : 'text-muted-foreground',
                                )}
                            >
                                {collection.isPublic ? 'Public' : 'Private'}
                            </Text>
                        </View>
                    )}
                </View>
                <Text
                    className="text-2xl text-foreground font-display leading-tight"
                    numberOfLines={3}
                >
                    {collection.title}
                </Text>
                {description ? (
                    <Text
                        className="mt-1.5 text-[13px] font-sans text-muted-foreground leading-snug"
                        numberOfLines={3}
                    >
                        {description}
                    </Text>
                ) : null}

                <View className="mt-2.5 flex-row flex-wrap items-center gap-1.5">
                    {metaParts.map((part, index) => (
                        <React.Fragment key={`${part.label}-${index}`}>
                            {index > 0 && (
                                <View className="w-1 h-1 bg-muted-foreground/60 rounded-full" />
                            )}
                            <Text
                                className={cn(
                                    'text-xs text-muted-foreground',
                                    part.strong && 'font-semibold',
                                )}
                            >
                                {part.label}
                            </Text>
                        </React.Fragment>
                    ))}
                </View>
            </View>

            {/* ── Controls (playlists + albums) ─────────────────────────── */}
            {(collection.type === 'playlist' || collection.type === 'album') && (
                <View className="mt-5 flex-row items-center gap-3 w-full">
                    {/* Primary Play / Pause pill (Sonic amber CTA) */}
                    <AnimatedPressable
                        className="bg-amber-300 rounded-full h-11 flex-row items-center justify-center gap-2 px-6"
                        pressableStyle={{ height: 44 }}
                        feedback="timing"
                        pressedOpacity={0.75}
                        scaleTo={0.96}
                        disabled={pillDisabled}
                        disabledOpacity={isBusy ? 0.9 : 0.45}
                        onPress={onTogglePlay ?? onPlay}
                        accessibilityLabel={pillLabel}
                    >
                        {isBusy ? (
                            <ActivityIndicator size="small" color="#0a0a0a" />
                        ) : (
                            <Icon as={PillIcon} size={17} className="fill-black text-black" />
                        )}
                        <Text className="text-black font-sans-bold text-sm">{pillLabel}</Text>
                    </AnimatedPressable>

                    {/* Shuffle shows for every list with tracks. */}
                    <AnimatedPressable
                        className={cn(
                            'w-11 h-11 rounded-full items-center justify-center border',
                            shuffleEnabled
                                ? 'bg-amber-300/15 border-amber-300/40'
                                : 'bg-white/5 border-white/10',
                        )}
                        disabled={isEmpty}
                        hitSlopSize={10}
                        scaleTo={0.9}
                        feedback="snappy"
                        onPress={() => void toggleShuffle()}
                        accessibilityRole="button"
                        accessibilityLabel={shuffleEnabled ? 'Turn shuffle off' : 'Turn shuffle on'}
                        accessibilityState={{ selected: shuffleEnabled, disabled: isEmpty }}
                    >
                        <Icon as={Shuffle} size={19} className={shuffleEnabled ? 'text-amber-300' : 'text-foreground'} />
                    </AnimatedPressable>

                    {/* Share: local playlists + remote albums (never mixes). */}
                    {canShare && !collection.isMix && (
                        <AnimatedPressable
                            className="w-11 h-11 rounded-full items-center justify-center border bg-white/5 border-white/10"
                            disabled={isEmpty}
                            hitSlopSize={10}
                            scaleTo={0.9}
                            feedback="snappy"
                            onPress={onSharePress}
                            accessibilityLabel="Share"
                        >
                            <Icon as={Share2} size={19} className="text-foreground" />
                        </AnimatedPressable>
                    )}

                    {/* More: owner playlists only, pinned to the right edge. */}
                    {!collection.isMix && collection.type === 'playlist' && (
                        <AnimatedPressable
                            className="w-11 h-11 rounded-full items-center justify-center border bg-white/5 border-white/10"
                            style={{ marginLeft: 'auto' }}
                            hitSlopSize={10}
                            scaleTo={0.9}
                            feedback="snappy"
                            onPress={onMorePress}
                            accessibilityLabel="More options"
                        >
                            <Icon as={EllipsisVertical} size={19} className="text-foreground" />
                        </AnimatedPressable>
                    )}
                </View>
            )}
        </View>
    );
});

CollectionAlbumHeader.displayName = 'CollectionAlbumHeader';
