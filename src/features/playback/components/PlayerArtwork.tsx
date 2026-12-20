import React, { useEffect } from 'react';
import { View, Dimensions } from 'react-native';
import { Image } from 'expo-image';
import { Music } from 'lucide-react-native';
import Animated, {
    Easing,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import { usePlaybackStore } from '@/features/playback';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
// Width aligned with PlayerControls' px-7 column (28px each side), so the
// artwork edges line up with the title/progress/controls; the height cap
// here and PlayerScreen's measured-hero maxSize keep it from crowding the
// controls on small phones / large system fonts. Still square.
const ARTWORK_WIDTH_SIZE = SCREEN_WIDTH - 56;
const ARTWORK_HEIGHT_CAP = SCREEN_HEIGHT * 0.44;

// Soft neutral shadow: dark and low-opacity for edge separation without a
// halo. Explicit geometry (no tailwind shadow class) so both platforms get
// the same modest shape — Android elevation ignores shadowColor anyway.
const NEUTRAL_SHADOW_STYLE = {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 10,
} as const;

const PAUSED_SCALE = 0.86;
// Calm eased timing, zero overshoot: withTiming can never pass its target.
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
const PAUSE_DURATION = 300;
const RESUME_DURATION = 260;

interface PlayerArtworkProps {
    artworkUri: string | null;
    animatedStyle?: any;
    /** Available hero height (already padded by the caller). The artwork
     *  shrinks to fit a tight hero instead of overflowing it. */
    maxSize?: number;
}

export const PlayerArtwork = React.memo(function PlayerArtwork({ artworkUri, animatedStyle, maxSize }: PlayerArtworkProps) {
    const artworkSize = Math.max(
        0,
        Math.min(
            ARTWORK_WIDTH_SIZE,
            ARTWORK_HEIGHT_CAP,
            maxSize ?? Number.POSITIVE_INFINITY,
        ),
    );
    // Loading/buffering counts as playing so the artwork never flickers
    // mid-resolve. Narrow selector inside this component only.
    const playingLike = usePlaybackStore(
        (s) => s.status === 'playing' || s.status === 'loading',
    );
    const reduceMotion = useReducedMotion();
    // Mount at the current state's scale: no animation on first paint.
    const scale = useSharedValue(playingLike ? 1 : PAUSED_SCALE);

    useEffect(() => {
        const target = playingLike ? 1 : PAUSED_SCALE;
        if (reduceMotion) {
            scale.value = target;
        } else {
            scale.value = withTiming(target, {
                duration: playingLike ? RESUME_DURATION : PAUSE_DURATION,
                easing: EASE_OUT,
            });
        }
    }, [playingLike, reduceMotion, scale]);

    const scaleStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    return (
        // Shadow lives on a single layer behind the image: it carries its
        // own background + radius (Android elevation needs an opaque
        // outline) and shares the pause-scale value, so the opaque backing
        // never peeks out as a black patch around a shrunk artwork. It
        // stays outside the clipped, hardware-textured image view, so only
        // the shadow re-rasterizes during the short pause transition.
        <Animated.View className="self-center" style={animatedStyle}>
            {/* The shadow layer shares the pause-scale value as a sibling,
                so it sits exactly behind the artwork at every scale.
                Outside the hardware-textured view: texture upload would
                clip the shadow spill. */}
            <Animated.View
                className="absolute rounded-2xl bg-zinc-900"
                style={[
                    { width: artworkSize, height: artworkSize },
                    scaleStyle,
                    NEUTRAL_SHADOW_STYLE,
                ]}
            />
            {/* Inner view: the pause scale never conflicts with the outer
                animatedStyle transforms. Hardware texture on Android uploads
                the layer once so the scale transform composites free. */}
            <Animated.View style={scaleStyle} renderToHardwareTextureAndroid>
                <View
                    className="overflow-hidden rounded-2xl bg-zinc-900"
                    style={{ width: artworkSize, height: artworkSize }}
                >
                    {artworkUri ? (
                        <Image
                            source={{ uri: artworkUri }}
                            style={{ width: '100%', height: '100%' }}
                            contentFit="cover"
                            cachePolicy="memory-disk"
                            transition={200}
                        />
                    ) : (
                        <View className="flex-1 items-center justify-center bg-zinc-800">
                            <Music color="rgba(255,255,255,0.4)" size={64} />
                        </View>
                    )}
                </View>
            </Animated.View>
        </Animated.View>
    );
});
