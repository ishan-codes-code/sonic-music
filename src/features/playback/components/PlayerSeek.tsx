import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text } from 'react-native';
import Slider from '@react-native-community/slider';
import { usePlaybackStore, usePlayer } from '@/features/playback';
import { useProgress } from '@rntp/player';
import {
    SEEK_HOLD_TIMEOUT_MS,
    shouldReleaseSeekHold,
} from '../utils/seekHold';

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatTime(seconds: number): string {
    if (!seconds || isNaN(seconds) || seconds < 0) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
}

// The native slider insets its track by roughly the thumb radius
// (~12–16px) inside its layout box. Pulling the slider wider by this much
// on both sides lands the visible track edges exactly on the column edges
// the title/timestamps use (see PlayerControls geometry notes).
const SLIDER_EDGE_COMPENSATION = 14;

// ─── Component ───────────────────────────────────────────────────────────────

/**
 * Seek bar that polls at 1s (down from 0.2s) — a 5× reduction in re-render
 * frequency. At 1s cadence the text/slider updates are imperceptible to users
 * during normal playback; only active sliding needs sub-second precision, which
 * is handled locally by isSliding state. The track/thumb render crisp white:
 * the palette accent falls back to dull grey/pastel on dark covers.
 */
export const PlayerSeek = React.memo(function PlayerSeek() {
    // 1s interval: slider thumb smoothness comes from the native Slider component,
    // not from React re-renders. Labels at 1s are perfectly adequate.
    const { position, duration: nativeDuration } = useProgress(1);
    const { seek } = usePlayer();
    const storeDuration = usePlaybackStore(s => s.duration);
    const currentSongId = usePlaybackStore(s => s.currentSong?.id);
    const currentSongIdRef = useRef(currentSongId);
    currentSongIdRef.current = currentSongId;

    // Hardened check: must be a positive finite number, not the native 'unset' sentinel
    const isValidNativeDuration =
        typeof nativeDuration === 'number' &&
        nativeDuration > 0 &&
        nativeDuration < 86400; // max 24h
    const duration = isValidNativeDuration
        ? nativeDuration
        : storeDuration > 0
        ? storeDuration
        : 0;

    const [isSliding, setIsSliding] = useState(false);
    const [slidingValue, setSlidingValue] = useState(0);
    // Post-release hold: after seek() resolves, the 1s poll can still
    // report the pre-seek position, so keep showing the released value
    // until the poll lands within tolerance of it (or the timeout fires).
    const [holdTarget, setHoldTarget] = useState<number | null>(null);
    const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const canSeek = duration > 0;

    const clearHold = useCallback(() => {
        if (holdTimerRef.current) {
            clearTimeout(holdTimerRef.current);
            holdTimerRef.current = null;
        }
        setHoldTarget(null);
    }, []);

    const displayedPosition = isSliding
        ? slidingValue
        : holdTarget !== null
          ? holdTarget
          : position;

    // Release the hold as soon as the polled position catches up.
    useEffect(() => {
        if (
            shouldReleaseSeekHold({
                target: holdTarget,
                position,
                timedOut: false,
            })
        ) {
            clearHold();
        }
    }, [holdTarget, position, clearHold]);

    useEffect(() => {
        return () => {
            if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
        };
    }, []);

    // A hold belongs to the song it was released on: a track change (next,
    // previous, auto-advance) drops it so the new song shows its own poll.
    const prevSongIdRef = useRef(currentSongId);
    useEffect(() => {
        if (prevSongIdRef.current !== currentSongId) {
            prevSongIdRef.current = currentSongId;
            clearHold();
        }
    }, [currentSongId, clearHold]);

    // ── Callbacks ────────────────────────────────────────────────────────────

    const handleSlidingStart = useCallback(() => {
        if (!canSeek) return;
        // A new slide cancels any post-release hold.
        clearHold();
        setSlidingValue(displayedPosition);
        setIsSliding(true);
    }, [canSeek, clearHold, displayedPosition]);

    const handleValueChange = useCallback((value: number) => {
        setSlidingValue(value);
    }, []);

    const handleSlidingComplete = useCallback(
        async (value: number) => {
            if (!canSeek) {
                setIsSliding(false);
                return;
            }
            const nextPosition = Math.min(Math.max(value, 0), duration);
            setSlidingValue(nextPosition);
            const songIdAtStart = currentSongIdRef.current;
            const landed = await seek(nextPosition);
            setIsSliding(false);
            // A failed seek installs no hold; a completion that resolves
            // after a track change belongs to the previous song — drop it.
            if (!landed || songIdAtStart !== currentSongIdRef.current) {
                return;
            }
            // Hold the released value until the poll catches up (release
            // effect above) or the timeout fires, whichever comes first.
            setHoldTarget(nextPosition);
            if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
            holdTimerRef.current = setTimeout(() => {
                holdTimerRef.current = null;
                setHoldTarget(null);
            }, SEEK_HOLD_TIMEOUT_MS);
        },
        [canSeek, duration, seek]
    );

    return (
        <View className="w-full">
            <View style={{ marginHorizontal: -SLIDER_EDGE_COMPENSATION }}>
                <Slider
                    className="h-8 w-full"
                    minimumValue={0}
                    maximumValue={duration > 0 ? duration : 1}
                    value={displayedPosition}
                    disabled={!canSeek}
                    onSlidingStart={handleSlidingStart}
                    onValueChange={handleValueChange}
                    onSlidingComplete={handleSlidingComplete}
                    minimumTrackTintColor="#FFFFFF"
                    maximumTrackTintColor="rgba(255,255,255,0.2)"
                    thumbTintColor="#FFFFFF"
                />
            </View>
            <View className="flex-row justify-between -mt-1">
                <Text
                    className="font-sans-medium text-[11px] text-white/60"
                    style={{ fontVariant: ['tabular-nums'] }}
                >
                    {formatTime(displayedPosition)}
                </Text>
                <Text
                    className="font-sans-medium text-[11px] text-white/60"
                    style={{ fontVariant: ['tabular-nums'] }}
                >
                    {formatTime(duration)}
                </Text>
            </View>
        </View>
    );
});
