import { Image } from 'expo-image';
import React, { useRef, useState } from 'react';
import { Dimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { BACKDROP_OPACITY } from '../utils/playerGradient';

/**
 * Kill switch for the blurred-artwork layer: when false the player falls
 * back to the tonal wash alone (the readability overlay still applies).
 */
export const BACKDROP_BLUR_ENABLED = true;

// Tiny source upscaled by a transform: the GPU smooths the upscale, and a
// small blur radius melts the rest. 32px keeps the decode + blur cheap.
const SOURCE_SIZE = 32;
const BLUR_RADIUS = 8;
// Matches the wash crossfade so the two ease in step.
const SWAP_CROSSFADE_MS = 600;

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
// Uniform scale so the square source covers the larger screen dimension;
// the overflow-hidden container clips the spill on the other axis.
const COVER_SCALE = Math.ceil(
    Math.max(SCREEN_WIDTH, SCREEN_HEIGHT) / SOURCE_SIZE,
);

/**
 * Blurred copy of the playing artwork over the tonal wash (Apple-style
 * multi-hue richness). Renders nothing until the image loads and nothing
 * on failure, so the wash shows through — never a black flash. The swap
 * crossfades internally via expo-image transition; reduce motion swaps
 * instantly.
 */
export const BlurredBackdrop = React.memo(function BlurredBackdrop({
    artworkUri,
}: {
    artworkUri: string | null;
}) {
    const reduceMotion = useReducedMotion();
    // Failed URIs unmount the image (wash only) instead of sitting on a
    // broken load. A new URI renders normally; the ref guards the error
    // handler so an old request's late error never hides newer artwork.
    const [failedUri, setFailedUri] = useState<string | null>(null);
    const uriRef = useRef(artworkUri);
    uriRef.current = artworkUri;
    if (!artworkUri || failedUri === artworkUri) return null;
    return (
        <View
            className="absolute inset-0 items-center justify-center overflow-hidden"
            style={{ opacity: BACKDROP_OPACITY }}
            pointerEvents="none"
            // Rasterize once: without this Android re-blends the 29x-upscaled
            // blur on every lyrics scroll frame underneath.
            renderToHardwareTextureAndroid
        >
            <Image
                source={{ uri: artworkUri }}
                style={{
                    width: SOURCE_SIZE,
                    height: SOURCE_SIZE,
                    transform: [{ scale: COVER_SCALE }],
                }}
                contentFit="cover"
                blurRadius={BLUR_RADIUS}
                cachePolicy="memory-disk"
                transition={reduceMotion ? 0 : SWAP_CROSSFADE_MS}
                onError={() => {
                    if (uriRef.current === artworkUri) {
                        setFailedUri(artworkUri);
                    }
                }}
            />
        </View>
    );
});
