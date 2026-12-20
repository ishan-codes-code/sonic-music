import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import {
    LayoutChangeEvent,
    Text,
    View,
    type StyleProp,
    type TextStyle,
} from 'react-native';
import Animated, {
    Easing,
    cancelAnimation,
    runOnJS,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import { usePlaybackStore } from '@/features/playback';
import { getMarqueeMaskColors, shouldMarquee } from './marqueeDecision';

const GAP = 48;
// Width of the hidden measurer. Yoga constrains an absolutely positioned,
// auto-width child to its column-direction owner's width (FitContent), which
// wraps the text and reports the container width instead of the true line
// width. An explicit width far beyond any real title keeps the measurer on
// one line so onTextLayout reports the true intrinsic width.
const MEASURER_WIDTH = 10000;
// Slack on each scrolling copy: with width exactly textWidth, Android can
// ellipsize a fractionally-measured line. Both copies share it, so the loop
// math (scroll one copy + gap) stays seamless.
const COPY_SLACK = 2;
const SPEED_PX_PER_SEC = 45;
const START_HOLD_MS = 1500;
const END_HOLD_MS = 600;
const FADE_WIDTH = 14;

type MarqueeTextProps = {
    text: string;
    className?: string;
    style?: StyleProp<TextStyle>;
    /**
     * Holds the loop at the start, exactly like paused playback (eases back
     * to the start, restarts on release). The miniplayer sets this while its
     * swipe gesture is active so the two motions never run together.
     */
    paused?: boolean;
};

/**
 * Single-line text that scrolls itself when (and only when) it overflows.
 * All motion runs on the UI thread: what you see is a translated row, never
 * a React re-render. Static plain text when the content fits, while paused
 * (eases back to the start), when `paused` is set, or under reduce motion.
 */
export const MarqueeText = React.memo(function MarqueeText({
    text,
    className,
    style,
    paused = false,
}: MarqueeTextProps) {
    // Narrow subscription inside the component that needs it: play/pause
    // flips re-render only this leaf, never the parent screen.
    const isPlaying = usePlaybackStore((s) => s.status === 'playing');
    const reduceMotion = useReducedMotion();
    const [containerWidth, setContainerWidth] = useState(0);
    const [textSize, setTextSize] = useState({ width: 0, height: 0 });
    // Mask state only: flips at scroll start/end and pause transitions,
    // never per frame. False at rest keeps the left edge fully opaque.
    const [isScrolling, setIsScrolling] = useState(false);
    const offset = useSharedValue(0);

    const textWidth = textSize.width;
    const overflow = shouldMarquee(containerWidth, textWidth, reduceMotion);

    // Phase loop: rest at offset 0 (START_HOLD) → scroll one copy + gap to
    // -distance (the reset is invisible: copy two starts where copy one
    // did) → rest (END_HOLD) → repeat. `isScrolling` flips only at phase
    // transitions — holds are JS timers, the scroll itself is one linear
    // withTiming whose completion callback (via runOnJS) starts the end
    // hold, so offset and mask state can never drift apart. Cleanup
    // cancels timers + animation on pause/unmount/song change; the
    // cancelled flag also neutralizes late animation callbacks.
    useEffect(() => {
        let cancelled = false;
        const timers: ReturnType<typeof setTimeout>[] = [];
        const later = (fn: () => void, ms: number) => {
            timers.push(
                setTimeout(() => {
                    if (!cancelled) fn();
                }, ms),
            );
        };
        const distance = textWidth + COPY_SLACK + GAP;
        const scrollDuration = (distance / SPEED_PX_PER_SEC) * 1000;

        function afterScroll() {
            if (cancelled) return;
            setIsScrolling(false);
            later(cycle, END_HOLD_MS);
        }
        function afterPauseEase() {
            if (!cancelled) setIsScrolling(false);
        }
        function cycle() {
            if (cancelled) return;
            offset.value = 0;
            setIsScrolling(false);
            later(() => {
                setIsScrolling(true);
                offset.value = withTiming(
                    -distance,
                    { duration: scrollDuration, easing: Easing.linear },
                    (finished) => {
                        if (finished && !cancelled) runOnJS(afterScroll)();
                    },
                );
            }, START_HOLD_MS);
        }

        if (!overflow) {
            cancelAnimation(offset);
            offset.value = 0;
            setIsScrolling(false);
        } else if (!isPlaying || paused) {
            cancelAnimation(offset);
            if (offset.value !== 0) {
                // Easing back counts as scrolling (both edges fade) until
                // the offset settles at 0, then the left edge goes sharp.
                setIsScrolling(true);
                offset.value = withTiming(
                    0,
                    { duration: 300, easing: Easing.out(Easing.ease) },
                    (finished) => {
                        if (finished && !cancelled) {
                            runOnJS(afterPauseEase)();
                        }
                    },
                );
            } else {
                setIsScrolling(false);
            }
        } else {
            cycle();
        }
        return () => {
            cancelled = true;
            timers.forEach(clearTimeout);
            cancelAnimation(offset);
        };
    }, [overflow, isPlaying, paused, textWidth, offset]);

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: offset.value }],
    }));

    const handleContainerLayout = (event: LayoutChangeEvent) => {
        const width = event.nativeEvent.layout.width;
        setContainerWidth((prev) => (prev === width ? prev : width));
    };

    // Fade stops from the measured width so narrow containers keep a gradient.
    const fadeStop =
        containerWidth > 0
            ? Math.min(FADE_WIDTH / containerWidth, 0.25)
            : 0.15;

    return (
        <View
            onLayout={handleContainerLayout}
            className="w-full overflow-hidden"
        >
            {/* Hidden measurer: the full untruncated line, rendered once.
                Explicit MEASURER_WIDTH (see above) keeps it to one line;
                pointerEvents none because the invisible node extends past
                the container and must never steal touches. */}
            <Text
                pointerEvents="none"
                onTextLayout={(event) => {
                    const line = event.nativeEvent.lines[0];
                    const width = line?.width ?? 0;
                    const height = line?.height ?? 0;
                    setTextSize((prev) =>
                        prev.width === width && prev.height === height
                            ? prev
                            : { width, height },
                    );
                }}
                style={[
                    style,
                    {
                        position: 'absolute',
                        opacity: 0,
                        width: MEASURER_WIDTH,
                    },
                ]}
                className={className}
            >
                {text}
            </Text>
            {!overflow ? (
                <Text
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    style={style}
                    className={className}
                >
                    {text}
                </Text>
            ) : (
                <MaskedView
                    style={{ height: textSize.height }}
                    maskElement={
                        <LinearGradient
                            style={{ flex: 1 }}
                            colors={getMarqueeMaskColors(isScrolling)}
                            locations={[0, fadeStop, 1 - fadeStop, 1]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                        />
                    }
                >
                    <Animated.View
                        style={[
                            {
                                flexDirection: 'row',
                                width: (textWidth + COPY_SLACK) * 2 + GAP,
                                height: textSize.height,
                            },
                            animatedStyle,
                        ]}
                    >
                        <Text
                            numberOfLines={1}
                            style={[{ width: textWidth + COPY_SLACK }, style]}
                            className={className}
                        >
                            {text}
                        </Text>
                        <View style={{ width: GAP }} />
                        <Text
                            numberOfLines={1}
                            style={[{ width: textWidth + COPY_SLACK }, style]}
                            className={className}
                        >
                            {text}
                        </Text>
                    </Animated.View>
                </MaskedView>
            )}
        </View>
    );
});
