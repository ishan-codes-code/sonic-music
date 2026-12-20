import { useRouter, usePathname } from 'expo-router';
import { Music, Pause, Play, Plus } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
    Easing,
    FadeInDown,
    FadeOutDown,
    interpolateColor,
    runOnUI,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';


import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { MarqueeText } from '@/components/MarqueeText';
import { useBottomSheet } from '@/features/drawer';
import { useArtworkColors } from '@/features/artwork-colors';
import { usePlaybackStore, usePlayer } from '@/features/playback';
import { songArtworkUri } from '@/features/playback/utils/songArtworkUri';
import { LinearGradient } from 'expo-linear-gradient';
import { GestureDetector } from 'react-native-gesture-handler';
import AddToPlaylistDrawer from '@/features/library/components/AddToPlaylistDrawer';
import { PlaybackLoadingIndicator } from '@/features/playback/components/PlaybackLoadingIndicator';
import { Icon } from '@/components/ui/icon';
import { useMiniplayerSwipe } from '../hooks/useMiniplayerSwipe';
import { MINIPLAYER_CARD_HEIGHT, MINIPLAYER_TAB_BAR_OFFSET } from '../constants';

/**
 * MiniplayerScreen
 *
 * Migrated from GlobalPlayer. Re-architected for the miniplayer feature module.
 * Uses Tailwind (NativeWind) and React Native Reusables for a modern, optimized UI.
 */

// Static styles/values shared by every render.
const SHADOW_STYLE = {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 16,
};
const CARD_STYLE = {
    ...SHADOW_STYLE,
    height: MINIPLAYER_CARD_HEIGHT,
};
const FALLBACK_GRADIENT_COLORS = ["#1c1c1f", "#000000"] as const;
// Artwork crossfade and card background ease, kept near the 220ms text
// slide-in so the three land roughly in step.
const ARTWORK_TRANSITION_MS = 250;
const BACKGROUND_TRANSITION_MS = 400;

/**
 * Progress bar with its own position/duration subscription: progress ticks
 * re-render only this memoized leaf, not the whole miniplayer.
 */
const MiniplayerProgress = React.memo(function MiniplayerProgress() {
    const position = usePlaybackStore((s) => s.position);
    const duration = usePlaybackStore((s) => s.duration);
    const progressPercent = duration > 0 ? (position / duration) * 100 : 0;
    return (
        <View className="px-2 pb-0.5">
            <Progress
                value={progressPercent}
                className="h-[2px] bg-white/10 rounded-full"
                indicatorClassName="bg-white"
            />
        </View>
    );
});
export default function MiniplayerScreen() {
    const router = useRouter();
    const pathname = usePathname();
    const { pause, resume, skipToNext, skipToPreviousItem } = usePlayer();
    const { open } = useBottomSheet();
    const insets = useSafeAreaInsets();
    const { pan, swipeStyle, gestureActive, onCardLayout, onTextBlockLayout } = useMiniplayerSwipe({
        skipToNext,
        skipToPreviousItem,
    });

    const bottomOffset = MINIPLAYER_TAB_BAR_OFFSET + Math.max(insets.bottom, 8);

    // Playback State (position/duration live in MiniplayerProgress so ticks
    // don't re-render this component)
    const currentSong = usePlaybackStore((s) => s.currentSong);
    const status = usePlaybackStore((s) => s.status);

    // Derived State
    const isVisible = useMemo(() => currentSong !== null && status !== 'idle' && pathname !== '/player', [currentSong, status, pathname]);
    const isPlaying = status === 'playing';

    const artworkUri = useMemo(() => songArtworkUri(currentSong), [currentSong]);

    const artworkSource = useMemo(() => (artworkUri ? { uri: artworkUri } : undefined), [artworkUri]);
    const artistNames = useMemo(
        () => (currentSong ? currentSong.artists.map((a: any) => a.name).join(', ') : ''),
        [currentSong],
    );

    // Dynamic Background Color — extracted, saturated, and darkened by the service
    const { colors: artworkColors } = useArtworkColors(artworkUri);
    const baseColor = artworkColors?.primary ?? "#000000";

    // Animated card background: eases between extracted colors on the UI
    // thread. Each change captures the currently displayed color as the
    // start, so re-triggering mid-transition never jumps or flashes black.
    // useArtworkColors holds the old colors until extraction finishes, so
    // this only ever runs old → new (the new color eases in on arrival).
    const reduceMotion = useReducedMotion();
    const colorFromSV = useSharedValue(baseColor);
    const colorToSV = useSharedValue(baseColor);
    const colorProgressSV = useSharedValue(1);
    const backgroundStyle = useAnimatedStyle(() => ({
        backgroundColor: interpolateColor(
            colorProgressSV.value,
            [0, 1],
            [colorFromSV.value, colorToSV.value],
        ),
    }));
    const prevBaseColorRef = useRef(baseColor);
    useEffect(() => {
        if (prevBaseColorRef.current === baseColor) return;
        prevBaseColorRef.current = baseColor;
        if (reduceMotion) {
            // Instant change: no crossfade is intended under reduce motion.
            colorFromSV.value = baseColor;
            colorToSV.value = baseColor;
            colorProgressSV.value = 1;
            return;
        }
        runOnUI((next: string) => {
            'worklet';
            colorFromSV.value = interpolateColor(
                colorProgressSV.value,
                [0, 1],
                [colorFromSV.value, colorToSV.value],
            );
            colorToSV.value = next;
            colorProgressSV.value = 0;
            colorProgressSV.value = withTiming(1, {
                duration: BACKGROUND_TRANSITION_MS,
                easing: Easing.inOut(Easing.quad),
            });
        })(baseColor);
    }, [baseColor, reduceMotion, colorFromSV, colorToSV, colorProgressSV]);

    const handleToggle = () => {
        if (isPlaying) {
            pause();
        } else {
            resume();
        }
    };

    const handleOpenPlaylist = (e: any) => {
        e.stopPropagation();
        if (currentSong) {
            open(
                <AddToPlaylistDrawer
                    songId={currentSong.id}
                    title={currentSong.trackName}
                    subtitle={artistNames}
                    image={currentSong.image}
                />,
                ['55%', '82%']
            );
        }
    };

    const handleNavigateToPlayer = () => {
        router.push('/player' as any);
    };

    if (!isVisible) return null;

    return (
        <Animated.View
            entering={FadeInDown.duration(300)}
            exiting={FadeOutDown.duration(200)}
            className="absolute left-2.5 right-2.5 z-50"
            style={{ bottom: bottomOffset }}
        >
            <TouchableOpacity
                activeOpacity={0.95}
                onPress={handleNavigateToPlayer}
                onLayout={onCardLayout}
                className="rounded-xl overflow-hidden border border-white/5 shadow-2xl"
                style={CARD_STYLE}
            >
                {/* Background Layer */}
                <Animated.View
                    style={backgroundStyle}
                    className="absolute inset-0"
                />

                <View className="flex-1">
                    {/* Content Layer */}
                    <View className="flex-1 flex-row items-center px-3">
                        {/* Pan area (artwork + text): the gesture starts from
                            either, but only the text block animates. Controls
                            stay outside so they never move. */}
                        <GestureDetector gesture={pan}>
                            <View className="flex-1 flex-row items-center">
                                {/* Artwork (fixed): expo-image like the song cards,
                                    crossfading on source change. */}
                                <View className="w-11 h-11 rounded-lg overflow-hidden bg-white/5 justify-center items-center mr-3">
                                    {artworkSource ? (
                                        <Image
                                            source={artworkSource}
                                            style={{ width: '100%', height: '100%' }}
                                            contentFit="cover"
                                            transition={ARTWORK_TRANSITION_MS}
                                            cachePolicy="memory-disk"
                                        />
                                    ) : (
                                        <>
                                            <LinearGradient
                                                colors={FALLBACK_GRADIENT_COLORS}
                                                className="absolute inset-0"
                                            />
                                            <Icon as={Music} size={18} className='text-muted-foreground' />

                                        </>
                                    )}
                                </View>

                                {/* Text Metadata: same marquee as the full
                                    player, remounted per song so the loop
                                    restarts on track change, paused while
                                    the swipe gesture is active. The
                                    stationary wrapper clips the sliding
                                    inner view, so text never draws over the
                                    artwork or the controls; its flex-1 slot
                                    sits exactly between the artwork's right
                                    margin and the controls. Title uses the
                                    cards' display family (single weight: no
                                    font-semibold, Android would fake-bold
                                    it); artist keeps the cards' Inter
                                    treatment at the miniplayer's 13/11px
                                    scale for the fixed 62px bar. */}
                                <View
                                    onLayout={onTextBlockLayout}
                                    className="flex-1 justify-center overflow-hidden"
                                >
                                    <Animated.View
                                        style={swipeStyle}
                                        className="flex-1 justify-center"
                                    >
                                        <MarqueeText
                                            key={`mini-title-${currentSong?.id}`}
                                            text={currentSong?.trackName ?? ''}
                                            paused={gestureActive}
                                            className="font-display text-[13px] text-white leading-tight"
                                        />
                                        {/* Margin outside MarqueeText: inside the
                                            masked copies it would shift the line
                                            down within the fixed mask height and
                                            clip descenders (same as PlayerControls). */}
                                        <View className="mt-0.5">
                                            <MarqueeText
                                                key={`mini-artist-${currentSong?.id}`}
                                                text={artistNames}
                                                paused={gestureActive}
                                                className="font-sans text-[11px] text-white/60"
                                            />
                                        </View>
                                    </Animated.View>
                                </View>
                            </View>
                        </GestureDetector>

                        {/* Controls Group */}
                        <View className="flex-row items-center gap-1">
                            <Button
                                variant="ghost"
                                size="icon"
                                className="w-10 h-10"
                                onPress={handleOpenPlaylist}
                            >
                                <Plus color="white" size={24} />
                            </Button>

                            <Button
                                variant="ghost"
                                size="icon"
                                className="w-10 h-10"
                                onPress={(e) => {
                                    e.stopPropagation();
                                    handleToggle();
                                }}
                                disabled={status === 'loading'}
                            >
                                {status === 'loading' ? (
                                    <PlaybackLoadingIndicator color="white" size={22} />
                                ) : isPlaying ? (
                                    <Pause color="white" fill="white" size={22} />
                                ) : (
                                    <Play color="white" fill="white" size={22} />
                                )}
                            </Button>
                        </View>
                    </View>

                    {/* Optimized Progress Indicator (own subscription: ticks stay local) */}
                    <MiniplayerProgress />
                </View>
            </TouchableOpacity>
        </Animated.View>
    );
}