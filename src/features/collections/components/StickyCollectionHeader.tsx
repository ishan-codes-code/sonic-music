import React, { useState } from 'react';
import { View, StyleSheet, Platform, ActivityIndicator } from 'react-native';
import Animated, {
    SharedValue,
    useAnimatedStyle,
    useAnimatedReaction,
    interpolate,
    Extrapolation,
    useSharedValue,
    withSpring,
    runOnJS,
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { ChevronLeft, Play, Pause } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import { AnimatedPressable } from '@/components/AnimatedPressable';
import type { PlaybackStatus } from '@/features/playback/types';

// ─── PERFORMANCE NOTE ─────────────────────────────────────────────────────────
// We intentionally use a STATIC BlurView at full intensity wrapped in an
// Animated.View whose *opacity* we interpolate — NOT `animatedProps.intensity`.
//
// Why: Animating `intensity` forces the GPU to recompute the Gaussian blur
// kernel on every scroll frame (very expensive). Animating opacity of a
// pre-blurred layer only requires alpha compositing — essentially free.
// ─────────────────────────────────────────────────────────────────────────────

const BLUR_INTENSITY = Platform.OS === 'ios' ? 60 : 40;

interface StickyCollectionHeaderProps {
    scrollY: SharedValue<number>;
    title: string;
    insets: { top: number };
    threshold: number;
    tracksLength: number;
    /** Shared back handler (header arrow + Android hardware back in the screen). */
    onBack: () => void;
    /** Scrolled-state Play/Pause toggle; omit (loading/error) to hide it. */
    onTogglePlay?: () => void;
    isThisLoaded?: boolean;
    playbackStatus?: PlaybackStatus;
    /** Artwork-derived button accent (screen-computed, amber fallback). */
    accentColor?: string;
    /** Contrast-safe foreground to render on `accentColor`. */
    onAccentColor?: string;
}

export const StickyCollectionHeader = React.memo(({
    scrollY,
    title,
    insets,
    threshold,
    tracksLength,
    onBack,
    onTogglePlay,
    isThisLoaded = false,
    playbackStatus,
    accentColor = '#fcd34d',
    onAccentColor = '#0a0a0a',
}: StickyCollectionHeaderProps) => {

    // ── Blur container — opacity only, blur kernel is static ─────────────────
    const blurOpacityStyle = useAnimatedStyle(() => ({
        opacity: interpolate(
            scrollY.value,
            [threshold - 70, threshold],
            [0, 1],
            Extrapolation.CLAMP
        ),
    }));

    // ── Dark scrim ───────────────────────────────────────────────────────────
    const scrimStyle = useAnimatedStyle(() => ({
        opacity: interpolate(
            scrollY.value,
            [threshold - 70, threshold],
            [0, 1],
            Extrapolation.CLAMP
        ),
    }));

    // ── Title fade + subtle slide ────────────────────────────────────────────
    const titleStyle = useAnimatedStyle(() => ({
        opacity: interpolate(
            scrollY.value,
            [threshold - 20, threshold + 30],
            [0, 1],
            Extrapolation.CLAMP
        ),
        transform: [
            {
                translateY: interpolate(
                    scrollY.value,
                    [threshold - 20, threshold + 30],
                    [6, 0],
                    Extrapolation.CLAMP
                ),
            },
        ],
    }));

    // ── Scrolled flag (touch-safety for the Play/Pause button) ──────────────
    // Flipped ONLY on threshold crossing (zero per-frame JS work); an
    // opacity-0 Pressable must never intercept touches before the threshold.
    const [isScrolled, setIsScrolled] = useState(false);
    const prevScrolled = useSharedValue(false);
    useAnimatedReaction(
        () => scrollY.value >= threshold,
        (current) => {
            'worklet';
            if (current !== prevScrolled.value) {
                prevScrolled.value = current;
                runOnJS(setIsScrolled)(current);
            }
        },
    );

    // ── Play/Pause toggle fade (shares the title's fade window) ─────────────
    const toggleStyle = useAnimatedStyle(() => ({
        opacity: interpolate(
            scrollY.value,
            [threshold - 20, threshold + 30],
            [0, 1],
            Extrapolation.CLAMP
        ),
    }));

    const isToggleLoading = isThisLoaded && playbackStatus === 'loading';
    const isTogglePlaying = isThisLoaded && playbackStatus === 'playing';
    const toggleDisabled = tracksLength === 0 || isToggleLoading;
    const toggleLabel = isToggleLoading
        ? 'Loading'
        : isTogglePlaying
            ? 'Pause'
            : isThisLoaded && playbackStatus === 'paused'
                ? 'Resume'
                : 'Play';

    // ── Back button spring mount ─────────────────────────────────────────────
    const backScale = useSharedValue(0.82);
    React.useEffect(() => {
        backScale.value = withSpring(1, { damping: 16, stiffness: 220 });
    }, [backScale]);

    const backStyle = useAnimatedStyle(() => ({
        transform: [{ scale: backScale.value }],
    }));

    const HEADER_HEIGHT = insets.top + 56;

    return (
        <View
            style={[styles.container, { height: HEADER_HEIGHT, paddingTop: insets.top }]}
        >
            {/* ── Static blur — computed once, shown via opacity ────────── */}
            <Animated.View style={[StyleSheet.absoluteFill, blurOpacityStyle]} pointerEvents="none">
                <BlurView
                    intensity={BLUR_INTENSITY}
                    tint="dark"
                    style={{ flex: 1 }}
                    experimentalBlurMethod="dimezisBlurView"
                />
            </Animated.View>

            {/* ── Dark scrim ─────────────────────────────────────────────── */}
            <Animated.View
                style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle]}
                pointerEvents="none"
            />

            {/* ── Content row ───────────────────────────────────────────── */}
            <View style={styles.row}>

                {/* Back */}
                <Animated.View style={backStyle}>
                    <AnimatedPressable
                        scaleTo={0.85}
                        feedback="snappy"
                        hitSlopSize={10}
                        onPress={onBack}
                        accessibilityLabel="Go back"
                        className="w-10 h-10 items-center justify-center rounded-full bg-black/45 border border-white/10"
                    >
                        <Icon as={ChevronLeft} size={22} className="text-foreground" />
                    </AnimatedPressable>
                </Animated.View>

                {/* Title */}
                <Animated.View style={[styles.titleWrapper, titleStyle]}>
                    <Animated.Text
                        numberOfLines={1}
                        className="text-sm text-foreground font-display leading-tight"
                    >
                        {title}
                    </Animated.Text>
                    <Animated.Text
                        numberOfLines={1}
                        className="text-[10px] text-muted-foreground font-sans tracking-wide mt-0.5"
                    >
                        {tracksLength} {tracksLength === 1 ? 'song' : 'songs'}
                    </Animated.Text>
                </Animated.View>

                {/* Scrolled Play/Pause (or spacer to keep the title balanced) */}
                {onTogglePlay ? (
                    <Animated.View
                        style={toggleStyle}
                        pointerEvents={isScrolled ? 'auto' : 'none'}
                    >
                        <AnimatedPressable
                            scaleTo={0.85}
                            feedback="snappy"
                            hitSlopSize={10}
                            onPress={onTogglePlay}
                            disabled={toggleDisabled}
                            accessibilityLabel={toggleLabel}
                            className="w-10 h-10 items-center justify-center rounded-full"
                            pressableStyle={{ backgroundColor: accentColor }}
                        >
                            {isToggleLoading ? (
                                <ActivityIndicator size="small" color={onAccentColor} />
                            ) : isTogglePlaying ? (
                                <Icon as={Pause} size={18} color={onAccentColor} fill={onAccentColor} />
                            ) : (
                                <Icon as={Play} size={18} color={onAccentColor} fill={onAccentColor} className="ml-0.5" />
                            )}
                        </AnimatedPressable>
                    </Animated.View>
                ) : (
                    <View style={styles.spacer} />
                )}
            </View>
        </View>
    );
});

StickyCollectionHeader.displayName = 'StickyCollectionHeader';

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 50,
        overflow: 'hidden',
    },
    scrim: {
        backgroundColor: 'rgba(0,0,0,0.4)',
    },
    row: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        justifyContent: 'space-between',
    },
    titleWrapper: {
        flex: 1,
        alignItems: 'flex-start',
        paddingHorizontal: 12,
    },
    spacer: {
        width: 40,
    },
});