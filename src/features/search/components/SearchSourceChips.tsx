import React, { useCallback } from 'react';
import { View, Pressable, Text } from 'react-native';
import { useYtmSearchEnabled } from '../hooks/useYtmSearchEnabled';
import type { SearchEntity } from '../types';
import { cn } from '@/lib/utils';

interface SearchSourceChipsProps {
    searchType: SearchEntity;
    onSearchTypeChange: (entity: SearchEntity) => void;
}

// Colors + layout ride on className — the same pattern every working button
// in this app uses (bg via className, opacity-only style function). Full
// class names stay as static literals so NativeWind picks up both states:
// selected is always amber-400 (#fbbf24) with black text, unselected always
// #282828 with grey text.
const CHIP_BASE = 'h-8 rounded-full px-[14px] items-center justify-center';
const LABEL_BASE = 'text-[13px] font-semibold';

function SearchSourceChips({ searchType, onSearchTypeChange }: SearchSourceChipsProps) {
    const { ytmEnabled, setYtmEnabled } = useYtmSearchEnabled();

    const selectSongs = useCallback(() => onSearchTypeChange('song'), [onSearchTypeChange]);
    const selectAlbums = useCallback(() => onSearchTypeChange('album'), [onSearchTypeChange]);
    const selectArtists = useCallback(() => onSearchTypeChange('artist'), [onSearchTypeChange]);
    const selectItunes = useCallback(() => setYtmEnabled(false), [setYtmEnabled]);
    const selectYtm = useCallback(() => setYtmEnabled(true), [setYtmEnabled]);

    const songsSelected = searchType === 'song';
    const albumsSelected = searchType === 'album';
    const artistsSelected = searchType === 'artist';
    const itunesSelected = !ytmEnabled;

    return (
        <View className="gap-2 px-4 py-2">
            {/* Row 1 (primary): entity selector */}
            <View className="flex-row gap-2">
                <Pressable
                    onPress={selectSongs}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: songsSelected }}
                    accessibilityLabel="Search songs"
                    className={cn(CHIP_BASE, songsSelected ? 'bg-amber-400' : 'bg-[#282828]')}
                    style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
                >
                    <Text className={cn(LABEL_BASE, songsSelected ? 'text-black' : 'text-[#9ca3af]')}>
                        Songs
                    </Text>
                </Pressable>
                <Pressable
                    onPress={selectAlbums}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: albumsSelected }}
                    accessibilityLabel="Search albums"
                    className={cn(CHIP_BASE, albumsSelected ? 'bg-amber-400' : 'bg-[#282828]')}
                    style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
                >
                    <Text className={cn(LABEL_BASE, albumsSelected ? 'text-black' : 'text-[#9ca3af]')}>
                        Albums
                    </Text>
                </Pressable>
                <Pressable
                    onPress={selectArtists}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: artistsSelected }}
                    accessibilityLabel="Search artists"
                    className={cn(CHIP_BASE, artistsSelected ? 'bg-amber-400' : 'bg-[#282828]')}
                    style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
                >
                    <Text className={cn(LABEL_BASE, artistsSelected ? 'text-black' : 'text-[#9ca3af]')}>
                        Artists
                    </Text>
                </Pressable>
            </View>
            {/* Row 2 (secondary): song source. Albums are strictly iTunes and
                artists use Deezer with iTunes fallback, so the source toggle
                only exists while Songs is active. */}
            {songsSelected && (
                <View className="flex-row gap-2">
                    <Pressable
                        onPress={selectItunes}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: itunesSelected }}
                        accessibilityLabel="Search iTunes"
                        className={cn(CHIP_BASE, itunesSelected ? 'bg-amber-400' : 'bg-[#282828]')}
                        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
                    >
                        <Text className={cn(LABEL_BASE, itunesSelected ? 'text-black' : 'text-[#9ca3af]')}>
                            iTunes
                        </Text>
                    </Pressable>
                    <Pressable
                        onPress={selectYtm}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: ytmEnabled }}
                        accessibilityLabel="Search YouTube Music"
                        className={cn(CHIP_BASE, ytmEnabled ? 'bg-amber-400' : 'bg-[#282828]')}
                        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
                    >
                        <Text className={cn(LABEL_BASE, ytmEnabled ? 'text-black' : 'text-[#9ca3af]')}>
                            YouTube Music
                        </Text>
                    </Pressable>
                </View>
            )}
        </View>
    );
}

export default React.memo(SearchSourceChips);
