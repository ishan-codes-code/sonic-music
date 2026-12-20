import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { User } from 'lucide-react-native';
import { useArtworkColors, FALLBACK_ARTWORK_COLORS } from '@/features/artwork-colors';

const PORTRAIT_HEIGHT = 300;

interface ArtistHeroProps {
    /** Display name — the route's initial name renders on frame 1. */
    name: string;
    genre: string;
    /** Pre-formatted fan label ("1.4M fans") or null when unknown. */
    fansLabel: string | null;
    /** Deezer portrait or the related-card artwork passed via params. */
    portraitUrl: string | null | undefined;
    /** Newest release artwork: gradient wash + badge fallback without portrait. */
    fallbackArtwork: string | undefined;
    topInset: number;
}

function ArtistHero({ name, genre, fansLabel, portraitUrl, fallbackArtwork, topInset }: ArtistHeroProps) {
    const { colors: artworkColors } = useArtworkColors(portraitUrl ? undefined : fallbackArtwork);
    const wash = artworkColors?.gradient ?? FALLBACK_ARTWORK_COLORS.gradient;

    const metaLine = useMemo(() => {
        const parts = [genre, fansLabel].filter((part) => part && part.length > 0);
        return parts.length > 0 ? parts.join(' • ').toUpperCase() : null;
    }, [genre, fansLabel]);

    // ── No portrait: sleek compact header (never a stretched placeholder) ──
    if (!portraitUrl) {
        return (
            <View
                className="relative px-4"
                style={{ paddingTop: topInset + 64, paddingBottom: 20 }}
            >
                <LinearGradient
                    colors={wash.colors}
                    locations={wash.locations}
                    style={StyleSheet.absoluteFillObject}
                    pointerEvents="none"
                />
                <View className="flex-row items-center">
                    <View className="w-[72px] h-[72px] rounded-full bg-secondary/50 items-center justify-center mr-4 overflow-hidden">
                        {fallbackArtwork ? (
                            <ExpoImage
                                source={{ uri: fallbackArtwork }}
                                style={{ width: '100%', height: '100%' }}
                                contentFit="cover"
                                transition={0}
                                cachePolicy="memory-disk"
                            />
                        ) : (
                            <User size={30} color="#9ca3af" />
                        )}
                    </View>
                    <View className="flex-1 justify-center">
                        <Text numberOfLines={2} className="text-2xl text-foreground font-display leading-tight">
                            {name || 'Unknown Artist'}
                        </Text>
                        {metaLine && (
                            <Text numberOfLines={1} className="text-xs text-muted-foreground mt-1 tracking-widest">
                                {metaLine}
                            </Text>
                        )}
                    </View>
                </View>
            </View>
        );
    }

    // ── Portrait: tall atmospheric edge-to-edge image + bottom scrim ──────
    return (
        <View style={{ height: PORTRAIT_HEIGHT + topInset }}>
            <ExpoImage
                source={{ uri: portraitUrl }}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
                transition={200}
                cachePolicy="memory-disk"
            />
            <LinearGradient
                colors={['rgba(10,10,10,0.35)', 'rgba(10,10,10,0)', 'rgba(10,10,10,0.55)', '#0a0a0a']}
                locations={[0, 0.4, 0.75, 1]}
                style={StyleSheet.absoluteFillObject}
                pointerEvents="none"
            />
            <View className="absolute inset-x-0 bottom-0 px-4 pb-4">
                {metaLine && (
                    <Text numberOfLines={1} className="text-xs text-amber-300/90 mb-1 tracking-widest">
                        {metaLine}
                    </Text>
                )}
                <Text numberOfLines={2} style={{ fontSize: 32, lineHeight: 36 }} className="text-foreground font-display">
                    {name || 'Unknown Artist'}
                </Text>
            </View>
        </View>
    );
}

export default React.memo(ArtistHero);
