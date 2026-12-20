import React from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import Animated, {
    SharedValue,
    useAnimatedStyle,
    interpolate,
    Extrapolation,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { ChevronLeft } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import { AnimatedPressable } from '@/components/AnimatedPressable';

// ─── PERFORMANCE NOTE ─────────────────────────────────────────────────────────
// Same 60fps UI-thread pattern as StickyCollectionHeader: a STATIC BlurView at
// full intensity wrapped in an Animated.View whose *opacity* we interpolate —
// never `animatedProps.intensity` (recomputing the Gaussian kernel every
// scroll frame is far too expensive; alpha compositing is essentially free).
// ─────────────────────────────────────────────────────────────────────────────

const BLUR_INTENSITY = Platform.OS === 'ios' ? 60 : 40;

interface ArtistStickyHeaderProps {
    scrollY: SharedValue<number>;
    title: string;
    topInset: number;
    threshold: number;
    /** Shared back handler (header arrow + Android hardware back in the screen). */
    onBack: () => void;
}

export const ArtistStickyHeader = React.memo(({
    scrollY,
    title,
    topInset,
    threshold,
    onBack,
}: ArtistStickyHeaderProps) => {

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

    // ── Back button spring mount ─────────────────────────────────────────────
    const backScale = useSharedValue(0.82);
    React.useEffect(() => {
        backScale.value = withSpring(1, { damping: 16, stiffness: 220 });
    }, [backScale]);

    const backStyle = useAnimatedStyle(() => ({
        transform: [{ scale: backScale.value }],
    }));

    const HEADER_HEIGHT = topInset + 56;

    return (
        <View style={[styles.container, { height: HEADER_HEIGHT, paddingTop: topInset }]}>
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

            {/* ── Content row: back is always visible, title fades in ───── */}
            <View style={styles.row}>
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

                <Animated.View style={[styles.titleWrapper, titleStyle]}>
                    <Animated.Text
                        numberOfLines={1}
                        className="text-base text-foreground font-display leading-tight text-center"
                    >
                        {title}
                    </Animated.Text>
                </Animated.View>

                {/* Spacer to keep the title centred */}
                <View style={styles.spacer} />
            </View>
        </View>
    );
});

ArtistStickyHeader.displayName = 'ArtistStickyHeader';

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
        backgroundColor: 'rgba(0,0,0,0.32)',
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
        alignItems: 'center',
        paddingHorizontal: 12,
    },
    spacer: {
        width: 40,
    },
});
