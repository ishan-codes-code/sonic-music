import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { usePlaybackStore, usePlayer } from '@/features/playback';
import { LyricsToggleButton, LyricsView, useLyricsViewStore } from '@/features/lyrics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Smartphone, Share2, ListMusic } from 'lucide-react-native';
import { useBottomSheet } from '@/features/drawer';
import { useShallow } from 'zustand/react/shallow';

// Optimized Modular Components
import { PlayerHeader } from '../components/PlayerHeader';
import { PlayerArtwork } from '../components/PlayerArtwork';
import { PlayerControls } from '../components/PlayerControls';
import { PlayerBackground } from '../components/PlayerBackground';
import { PlayerQueueDrawer } from '../components/PlayerQueueDrawer';
import { useQueueSnapshotPrewarm } from '../hooks/useQueueSnapshotPrewarm';
import { songArtworkUri } from '../utils/songArtworkUri';
import { useArtworkColors } from '@/features/artwork-colors';
import { controlTintFor } from '../utils/playerGradient';
import { shareSong } from '@/features/song/utils/shareSong';
import { pickShareIdentity } from '@/features/song/utils/shareLink';
import { SongInfoDrawer } from '../components/SongInfoDrawer';

// Artwork <-> lyrics hero crossfade duration.
const HERO_CROSSFADE_MS = 250;

/**
 * Pixel-perfect Player Screen redesign utilizing NativeWind and UI UX Pro Max.
 * Decoupled from the queue list (now in Drawer) for maximum performance and 60FPS fluid motion.
 */


export const PlayerScreen = React.memo(() => {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { pause, resume, skipToNext, skipToPrevious, toggleRepeatMode } = usePlayer();
    const { open } = useBottomSheet();

    // Single subscription with shallow equality — avoids 4 separate store listeners
    // that each re-subscribe on every render cycle.
    const { currentSong, repeatMode, status, pendingJobId } = usePlaybackStore(
        useShallow(s => ({
            currentSong: s.currentSong,
            repeatMode: s.repeatMode,
            status: s.status,
            pendingJobId: s.pendingJobId,
        }))
    );
    const isPlaying = status === 'playing';
    const lyricsVisible = useLyricsViewStore((s) => s.visible);
    const reduceMotion = useReducedMotion();

    // Hero crossfade is shared-value driven — deliberately NOT Reanimated
    // entering/exiting layout animations: those also run when PlayerScreen
    // unmounts, fading the hero to a dark patch while the modal slides
    // away on back. Opacity here reacts only to lyricsVisible toggles
    // while mounted; first paint is gated (settled instantly), and reduce
    // motion swaps instantly. Both layers stay mounted after the first
    // lyrics open (LyricsView itself gates fetch + tracker on visibility).
    const lyricsOpacity = useSharedValue(lyricsVisible ? 1 : 0);
    const [hasOpenedLyrics, setHasOpenedLyrics] = useState(lyricsVisible);
    const [heroMounted, setHeroMounted] = useState(false);
    const [heroHeight, setHeroHeight] = useState(0);
    useEffect(() => {
        setHeroMounted(true);
    }, []);
    useEffect(() => {
        if (lyricsVisible) setHasOpenedLyrics(true);
    }, [lyricsVisible]);
    useEffect(() => {
        if (!heroMounted) return;
        const target = lyricsVisible ? 1 : 0;
        lyricsOpacity.value = reduceMotion
            ? target
            : withTiming(target, { duration: HERO_CROSSFADE_MS });
    }, [heroMounted, lyricsVisible, reduceMotion, lyricsOpacity]);
    const artworkHeroStyle = useAnimatedStyle(() => ({
        opacity: 1 - lyricsOpacity.value,
    }));
    const lyricsHeroStyle = useAnimatedStyle(() => ({
        opacity: lyricsOpacity.value,
    }));
    // Optical-centre bias: bottom padding on the centered artwork layer
    // lifts it by liftPad/2 without crowding the header (0 until measured).
    const liftPad = Math.round(heroHeight * 0.08);

    const artworkUri = useMemo(() => songArtworkUri(currentSong), [currentSong]);

    // Palette accent for the seek bar and active toggles (cache-shared with
    // the background and artwork instances; falls back to white).
    const { colors } = useArtworkColors(artworkUri);
    const accentColor = useMemo(() => controlTintFor(colors), [colors]);

    // External share identity (youtubeId wins, else the iTunes id). The
    // backend UUID is never shared; without an external id there is no link.
    const shareTarget = currentSong
        ? pickShareIdentity({
            youtubeId: currentSong.youtubeId,
            externalId: currentSong.externalId,
        })
        : null;

    // Include pause/resume in deps to avoid a stale closure bug
    const handleToggle = useCallback(() => {
        isPlaying ? pause() : resume();
    }, [isPlaying, pause, resume]);

    // Idle native read that keeps the queue snapshot cache warm, so the
    // drawer usually opens already seeded. Never runs on the open path.
    useQueueSnapshotPrewarm();

    const handleOpenQueue = useCallback(() => {
        // Single tall snap: body and footer fully visible at open.
        // Pan-down still closes (enablePanDownToClose on the sheet).
        open(<PlayerQueueDrawer />, ['92%']);
    }, [open]);

    // Stable reference so PlayerHeader never re-renders due to a new arrow on every cycle
    const handleBack = useCallback(() => {
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace('/home'); // fallback route
        }
    }, [router]);

    const handleMorePress = useCallback(() => {
        if (!currentSong) return;
        // No snap points: the compact info content sizes the sheet dynamically
        // (GlobalBottomSheet enables dynamic sizing when snaps are undefined).
        open(<SongInfoDrawer song={currentSong} />);
    }, [open, currentSong]);

    if (!currentSong) return null;

    return (
        <View className="flex-1 bg-black">
            {/* Immersive background with dynamic artwork colors */}
            <PlayerBackground artworkUri={artworkUri} />

            <View className="flex-1 justify-between" style={{ paddingBottom: insets.bottom + 12 }}>
                {/* Minimalist Top Bar */}
                <PlayerHeader
                    onBack={handleBack}
                    insetsTop={insets.top}
                    onMorePress={handleMorePress}
                />

                {/* Dominant Hero Section: artwork and lyrics layers crossfade
                    via shared opacity; the hidden layer takes no touches and
                    stays out of the accessibility tree. */}
                {/* Locked flex-1 hero height (no artwork-mode 50% cap): the
                    area never changes size between modes, so artwork and
                    controls never jump vertically on toggle. The measured
                    hero height caps the artwork (hero minus the upward
                    lift and a top gap) so a tight hero — small phone,
                    large system font — shrinks the artwork instead of
                    overflowing into the controls. */}
                <View
                    className="flex-1 justify-center"
                    onLayout={(event) => {
                        const { height } = event.nativeEvent.layout;
                        setHeroHeight((prev) =>
                            Math.abs(prev - height) > 0.5 ? height : prev,
                        );
                    }}
                >
                    <Animated.View
                        style={[StyleSheet.absoluteFill, artworkHeroStyle, { justifyContent: 'center', paddingBottom: liftPad }]}
                        renderToHardwareTextureAndroid
                        pointerEvents={lyricsVisible ? 'none' : 'auto'}
                        accessibilityElementsHidden={lyricsVisible}
                        importantForAccessibility={lyricsVisible ? 'no-hide-descendants' : 'auto'}
                    >
                        <PlayerArtwork
                            artworkUri={artworkUri}
                            maxSize={
                                heroHeight > 0
                                    ? Math.max(0, heroHeight - liftPad - 24)
                                    : undefined
                            }
                        />
                    </Animated.View>
                    <Animated.View
                        style={[StyleSheet.absoluteFill, lyricsHeroStyle]}
                        pointerEvents={lyricsVisible ? 'auto' : 'none'}
                        accessibilityElementsHidden={!lyricsVisible}
                        importantForAccessibility={lyricsVisible ? 'auto' : 'no-hide-descendants'}
                    >
                        {hasOpenedLyrics && (
                            <LyricsView songId={currentSong.id} accentColor={accentColor} />
                        )}
                    </Animated.View>
                </View>

                {/* Primary Interaction Area */}
                <View className="px-7 pb-4">
                    {status === 'loading' && pendingJobId && (
                        <Animated.View
                            entering={FadeInDown.duration(400)}
                            exiting={FadeOutDown.duration(300)}
                            className="mb-4 bg-white/10 px-4 py-3 rounded-xl border border-white/10"
                        >
                            <Text className="text-white/80 text-center text-sm font-medium leading-5">
                                Oh great, another song we don't have.{"\n"}
                                Please wait while we magically steal it from the internet...
                            </Text>
                        </Animated.View>
                    )}
                    <PlayerControls
                        currentSong={currentSong}
                        isPlaying={isPlaying}
                        status={status}
                        onToggle={handleToggle}
                        onNext={skipToNext}
                        onPrev={skipToPrevious}
                        repeatMode={repeatMode}
                        onToggleRepeat={toggleRepeatMode}
                        accentColor={accentColor}
                        lyricsVisible={lyricsVisible}
                        artworkUri={artworkUri}
                    />
                </View>

                {/* Utility Footer Bar */}
                <View className="h-12 flex-row items-center px-7">
                    <TouchableOpacity className="h-12 w-12 items-center justify-center -ml-[13px]" activeOpacity={0.6}>
                        <Smartphone size={20} color="white" opacity={0.6} />
                    </TouchableOpacity>

                    <View className="flex-1" />

                    {shareTarget && (
                        <TouchableOpacity className="h-12 w-12 items-center justify-center" activeOpacity={0.6} onPress={() => shareSong({ ...shareTarget, trackName: currentSong.trackName })}>
                            <Share2 size={20} color="white" opacity={0.6} />
                        </TouchableOpacity>
                    )}

                    <LyricsToggleButton accentColor={accentColor} />

                    <TouchableOpacity
                        className="h-12 w-12 items-center justify-center -mr-[13px]"
                        activeOpacity={0.6}
                        onPress={handleOpenQueue}
                    >
                        <ListMusic size={22} color="white" opacity={0.6} />
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
});
