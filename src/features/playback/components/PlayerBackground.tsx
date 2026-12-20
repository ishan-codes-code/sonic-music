import { useArtworkColors } from '@/features/artwork-colors';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
    Easing,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import {
    blendPlayerGradients,
    buildPlayerGradient,
    READABILITY_OVERLAY_COLORS,
    READABILITY_OVERLAY_LOCATIONS,
    type PlayerGradient,
} from '../utils/playerGradient';
import { BACKDROP_BLUR_ENABLED, BlurredBackdrop } from './BlurredBackdrop';

// Opacity crossfade between the settled and incoming gradients: the only
// thing that animates is layer opacity (UI thread, no per-frame JS, no
// animated color props). First paint is instant; reduce motion is instant.
const CROSSFADE_MS = 600;

export const PlayerBackground = React.memo(function PlayerBackground({
    artworkUri,
}: {
    artworkUri: string | null;
}) {
    const { colors } = useArtworkColors(artworkUri);
    const reduceMotion = useReducedMotion();
    // Cache hits resolve synchronously, so this is usually settled on mount.
    const gradient = useMemo(() => buildPlayerGradient(colors), [colors]);

    const topOpacity = useSharedValue(1);
    const [layers, setLayers] = useState(() => ({
        top: gradient,
        bottom: gradient,
    }));
    const layersRef = useRef<{ top: PlayerGradient; bottom: PlayerGradient }>(
        layers,
    );
    const mountedRef = useRef(false);

    // Phase 1: commit the next layer pair for the new palette. Fold what's
    // on screen into the back layer: a settled fade restarts from the
    // current top palette, a mid-fade retrigger from the exact blend — so
    // rapid skips continue from the screen, never black, and the latest
    // palette always wins.
    useEffect(() => {
        if (!mountedRef.current) {
            mountedRef.current = true;
            return;
        }
        if (reduceMotion) {
            const settled = { top: gradient, bottom: gradient };
            layersRef.current = settled;
            setLayers(settled);
            return;
        }
        const progress = topOpacity.value;
        const { top, bottom } = layersRef.current;
        const settled =
            progress >= 1 ? top : blendPlayerGradients(bottom, top, progress);
        const next = { top: gradient, bottom: settled };
        layersRef.current = next;
        setLayers(next);
    }, [gradient, reduceMotion, topOpacity]);

    // Phase 2: once the layers commit, reset opacity and fade — keyed on the
    // committed layers (not the palette), pre-paint, so a mid-fade retrigger
    // can never flash an older palette: the reset always applies to what's
    // painted. On mount the layout effect runs before the passive one sets
    // the flag, so first paint stays instant.
    useLayoutEffect(() => {
        if (!mountedRef.current) return;
        if (reduceMotion) {
            topOpacity.value = 1;
            return;
        }
        topOpacity.value = 0;
        topOpacity.value = withTiming(1, {
            duration: CROSSFADE_MS,
            easing: Easing.inOut(Easing.quad),
        });
    }, [layers, reduceMotion, topOpacity]);

    const topStyle = useAnimatedStyle(() => ({
        opacity: topOpacity.value,
    }));

    return (
        <View className="absolute inset-0 bg-black">
            <LinearGradient
                colors={layers.bottom.colors}
                locations={layers.bottom.locations}
                style={StyleSheet.absoluteFill}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
            />
            <Animated.View style={[StyleSheet.absoluteFill, topStyle]}>
                <LinearGradient
                    colors={layers.top.colors}
                    locations={layers.top.locations}
                    style={StyleSheet.absoluteFill}
                    start={{ x: 0.5, y: 0 }}
                    end={{ x: 0.5, y: 1 }}
                />
            </Animated.View>
            {/* Blurred artwork over the wash; self-crossfading, so it sits
                outside the wash layers. Wash shows through while loading. */}
            {BACKDROP_BLUR_ENABLED && (
                <BlurredBackdrop artworkUri={artworkUri} />
            )}
            {/* Readability overlay (pure-module constants, worst-case
                tested): uniform 0.55 black with extra darkening at the
                controls zone. */}
            <LinearGradient
                colors={READABILITY_OVERLAY_COLORS}
                locations={READABILITY_OVERLAY_LOCATIONS}
                style={StyleSheet.absoluteFill}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                pointerEvents="none"
            />
        </View>
    );
});
