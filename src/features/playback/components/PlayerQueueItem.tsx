import React, { useCallback, useMemo } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import { Image } from "expo-image";
import { Music, Pause, Play, X } from "lucide-react-native";
import type { PlaybackTrack, Song } from "../types";
import type { UpcomingRowModel } from "../utils/queueDrawerHelpers";
import { getDrawerArtworkKey } from "../utils/queueDrawerHelpers";
import { usePlaybackStore } from "../store";
import { usePlayer } from "../hooks/usePlayer";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import AudioWave from "@/components/AudioWave";
import { AnimatedPressable } from "@/components/AnimatedPressable";
import { getListArtworkUrl } from "@/features/search/utils/artwork";

const FOREGROUND_COLOR = "#ffffff";
const SECTION_LABEL_CLASS =
    "text-xs font-extrabold tracking-widest text-white/40";

// Row press layout as style objects: AnimatedPressable drops className, so
// the flex row (min-w-0 flex-1 flex-row items-center py-1) rides on styles.
// Opacity-only timing feedback matches the old activeOpacity 0.7.
const ROW_PRESS_WRAPPER_STYLE = { flex: 1, minWidth: 0 } as const;
const ROW_PRESSABLE_STYLE = {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
} as const;

function isTrackActive(
    currentSong: Song | null,
    currentTrack: PlaybackTrack | null,
    item: PlaybackTrack,
) {
    // Exact live identity is authoritative: when currentTrack exists, only
    // the playing copy highlights — a manual pick's unique media id must not
    // also light up its playlist copy. The song fallbacks below run only when
    // the track is missing (torn-down player state still holding a song).
    if (currentTrack?.mediaId) {
        return currentTrack.mediaId === item.mediaId;
    }
    if (!currentSong) return false;

    const song = item.song;

    return (
        currentSong.id === item.mediaId ||
        currentSong.id === song?.id ||
        (!!currentSong.externalId && currentSong.externalId === song?.externalId) ||
        (!!currentSong.trackKey && currentSong.trackKey === song?.trackKey)
    );
}

function ActiveQueueControl() {
    const { pause, resume } = usePlayer();
    const status = usePlaybackStore((s) => s.status);
    const isBuffering = status === "loading";
    const isPlaying = status === "playing";

    const handlePress = useCallback(() => {
        if (isBuffering) return;
        if (isPlaying) {
            pause();
        } else {
            void resume();
        }
    }, [isBuffering, isPlaying, pause, resume]);

    return (
        <TouchableOpacity
            onPress={handlePress}
            disabled={isBuffering}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={
                isPlaying ? "Pause current track" : "Play current track"
            }
            accessibilityState={{ busy: isBuffering, disabled: isBuffering }}
            className="h-10 w-10 items-center justify-center rounded-full bg-card "
        >
            {isBuffering ? (
                <ActivityIndicator size="small" color={FOREGROUND_COLOR} />
            ) : isPlaying ? (
                <Icon
                    as={Pause}
                    size={17}
                    className="text-foreground fill-foreground"
                />
            ) : (
                <Icon
                    as={Play}
                    size={17}
                    className="text-foreground fill-foreground"
                    style={{ marginLeft: 2 }}
                />
            )}
        </TouchableOpacity>
    );
}

type RNTPQueueItemProps = {
    model: UpcomingRowModel<PlaybackTrack>;
    onPressTrack: (mediaId: string, occurrence: number) => void;
    onRemoveTrack?: (mediaId: string, occurrence: number) => void;
};

function rowArtist(item: PlaybackTrack): string {
    return item.artist || item.song?.artists?.[0]?.name || "Unknown";
}

function areEqual(
    prev: RNTPQueueItemProps,
    next: RNTPQueueItemProps,
): boolean {
    const prevItem = prev.model.item;
    const nextItem = next.model.item;
    return (
        prev.model.key === next.model.key &&
        prev.model.sectionLabel === next.model.sectionLabel &&
        prevItem.title === nextItem.title &&
        rowArtist(prevItem) === rowArtist(nextItem) &&
        prevItem.song?.id === nextItem.song?.id &&
        prevItem.song?.externalId === nextItem.song?.externalId &&
        prevItem.song?.trackKey === nextItem.song?.trackKey &&
        getDrawerArtworkKey(prevItem.artworkUrl) ===
            getDrawerArtworkKey(nextItem.artworkUrl) &&
        prev.onPressTrack === next.onPressTrack &&
        prev.onRemoveTrack === next.onRemoveTrack
    );
}

export const RNTPQueueItem = React.memo(function RNTPQueueItem({
    model,
    onPressTrack,
    onRemoveTrack,
}: RNTPQueueItemProps) {
    const { item, mediaId, occurrence, sectionLabel } = model;
    const title = item.title;
    const artist = rowArtist(item);
    const artwork = item.artworkUrl;
    const artworkSource = useMemo(() => {
        // List-size URLs (48pt rows): full-size originals only cost decode
        // memory on scroll. Numeric uris (bundled assets) pass through.
        if (typeof artwork === "string") {
            return { uri: getListArtworkUrl(artwork) ?? artwork };
        }
        if (typeof artwork === "number") return artwork;
        const uri = artwork?.uri;
        if (typeof uri === "string") {
            const sized = getListArtworkUrl(uri) ?? uri;
            return artwork?.headers ? { uri: sized, headers: artwork.headers } : { uri: sized };
        }
        if (typeof uri === "number") return uri;
        return undefined;
    }, [artwork]);

    const active = usePlaybackStore((s) =>
        isTrackActive(s.currentSong, s.currentTrack, item),
    );
    const isPlaying = usePlaybackStore((s) => s.status === "playing");

    const handlePress = useCallback(() => {
        onPressTrack(mediaId, occurrence);
    }, [onPressTrack, mediaId, occurrence]);

    const handleRemove = useCallback(() => {
        onRemoveTrack?.(mediaId, occurrence);
    }, [onRemoveTrack, mediaId, occurrence]);

    return (
        <View>
            {sectionLabel && (
                <View className="pt-3 pb-1">
                    <Text className={SECTION_LABEL_CLASS}>
                        {sectionLabel}
                    </Text>
                </View>
            )}
            <View className="w-full flex-row items-center py-2">
                <AnimatedPressable
                    onPress={handlePress}
                    feedback="timing"
                    scaleTo={1}
                    pressedOpacity={0.7}
                    delayPressIn={80}
                    accessibilityRole="button"
                    accessibilityLabel={`Play ${title ?? "track"}`}
                    style={ROW_PRESS_WRAPPER_STYLE}
                    pressableStyle={ROW_PRESSABLE_STYLE}
                >
                    <View className="mr-3 h-12 w-12 overflow-hidden rounded-md bg-white/5">
                        {artwork ? (
                            <Image
                                source={artworkSource}
                                recyclingKey={mediaId}
                                style={{ width: "100%", height: "100%" }}
                                contentFit="cover"
                                cachePolicy="memory-disk"
                                transition={0}
                            />
                        ) : (
                            <View className="flex-1 items-center justify-center rounded-md bg-white/5">
                                <Music size={20} color="#ffffff" opacity={0.4} />
                            </View>
                        )}
                    </View>

                    <View className="mr-4 min-w-0 flex-1 justify-center">
                        <View className="min-w-0 flex-row items-end gap-2">
                            {active && (
                                <AudioWave
                                    isPlaying={isPlaying}
                                    barColor="#FCD34D"
                                    barWidth={2}
                                    maxHeight={16}
                                    minHeight={2}
                                />
                            )}
                            <Text
                                numberOfLines={1}
                                className={cn(
                                    "min-w-0 flex-1 text-[16px] font-display leading-5",
                                    active ? "text-amber-300" : "text-foreground",
                                )}
                            >
                                {title}
                            </Text>
                        </View>
                        <Text
                            numberOfLines={1}
                            className="mt-0.5 text-sm font-heading text-muted-foreground"
                        >
                            {artist}
                        </Text>
                    </View>
                </AnimatedPressable>
                {active ? (
                    <ActiveQueueControl />
                ) : onRemoveTrack ? (
                    <TouchableOpacity
                        onPress={handleRemove}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${title ?? "track"} from queue`}
                        className="h-10 w-10 items-center justify-center rounded-full bg-card"
                    >
                        <X size={16} color="white" />
                    </TouchableOpacity>
                ) : null}
            </View>
        </View>
    );
},
areEqual);
