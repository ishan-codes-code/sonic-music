import React, { useCallback } from 'react';
import { View, TouchableOpacity, Linking } from 'react-native';
import { Image } from 'expo-image';
import { Text } from '@/components/ui/text';
import { Music, ExternalLink, Wrench, ChevronRight } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import { useBottomSheet } from '@/features/drawer';
import { useToast } from '@/features/Toast/hooks/useToast';
import { FixSongDrawer } from './FixSongDrawer';
import type { Song } from '../types';

interface SongInfoDrawerProps {
    song: Song;
}

type ActionRowProps = {
    icon: React.ComponentProps<typeof Icon>['as'];
    title: string;
    accent: boolean;
    last: boolean;
    onPress: () => void;
};

// Menu-pattern action row: icon + title + chevron (no detail-style label).
function ActionRow({ icon, title, accent, last, onPress }: ActionRowProps) {
    return (
        <TouchableOpacity
            onPress={onPress}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={title}
            className={`flex-row items-center py-3 ${last ? '' : 'border-b border-muted/50'}`}
        >
            <View className="w-10 h-10 rounded-full bg-secondary/40 items-center justify-center mr-4">
                <Icon as={icon} size={18} className="text-amber-300" />
            </View>
            <Text className={`flex-1 text-base font-sans-medium ${accent ? 'text-amber-300' : 'text-foreground'}`}>
                {title}
            </Text>
            <Icon as={ChevronRight} size={18} className="text-muted-foreground/50" />
        </TouchableOpacity>
    );
}

export const SongInfoDrawer = React.memo(({ song }: SongInfoDrawerProps) => {
    const { open } = useBottomSheet();
    const { error: showError } = useToast();
    const artistNames = song.artists?.map((a) => a.name).join(', ') ?? 'Unknown Artist';

    // The drawer store holds a single content slot: open() while open swaps
    // the content in place (no stacking), so the fix form opens directly.
    const handleOpenSource = useCallback(async () => {
        if (!song.youtubeId) return;
        try {
            await Linking.openURL(`https://www.youtube.com/watch?v=${song.youtubeId}`);
        } catch {
            showError("Couldn't open the video.");
        }
    }, [song.youtubeId, showError]);

    const handleFixSong = useCallback(() => {
        open(<FixSongDrawer song={song} />, ['60%']);
    }, [open, song]);

    const actions = [
        ...(song.youtubeId
            ? [{ icon: ExternalLink, title: 'Open on YouTube', accent: false, onPress: handleOpenSource }]
            : []),
        { icon: Wrench, title: 'Wrong song? Fix it', accent: true, onPress: handleFixSong },
    ];

    return (
        <View className="px-6 pt-6 pb-8">
            {/* Compact header: artwork + truncated title/artist/album */}
            <View className="flex-row items-center mb-5">
                <View className="w-20 h-20 rounded-xl overflow-hidden bg-secondary/30 mr-4">
                    {song.image ? (
                        <Image
                            source={{ uri: song.image }}
                            style={{ width: '100%', height: '100%' }}
                            contentFit="cover"
                        />
                    ) : (
                        <View className="flex-1 items-center justify-center bg-indigo-500/20">
                            <Icon as={Music} size={32} className="text-indigo-400" />
                        </View>
                    )}
                </View>
                <View className="flex-1 min-w-0">
                    <Text numberOfLines={2} className="text-lg text-foreground font-display">
                        {song.trackName}
                    </Text>
                    <Text numberOfLines={1} className="text-sm text-muted-foreground mt-0.5">
                        {artistNames}
                    </Text>
                    {song.albumName ? (
                        <Text numberOfLines={1} className="text-xs text-muted-foreground/70 mt-0.5">
                            {song.albumName}
                        </Text>
                    ) : null}
                </View>
            </View>

            {/* Divider */}
            <View className="border-b border-muted mb-2" />

            {/* Actions render directly — nothing scrollable, nothing hidden */}
            {actions.map((item, index) => (
                <ActionRow
                    key={item.title}
                    icon={item.icon}
                    title={item.title}
                    accent={item.accent}
                    last={index === actions.length - 1}
                    onPress={item.onPress}
                />
            ))}
        </View>
    );
});

SongInfoDrawer.displayName = 'SongInfoDrawer';
