import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import { Gesture } from "react-native-gesture-handler";
import {
  Easing,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { usePlaybackStore } from "@/features/playback";
import { useSkipNextState } from "@/features/playback/hooks/useSkipNextState";
import { useSkipPreviousState } from "@/features/playback/hooks/useSkipPreviousState";

// Swipe left (negative X) = next, swipe right (positive X) = previous.
type SwipeDirection = -1 | 1;

// Commit once the drag passes a quarter of the card width, or the release
// flings past the velocity threshold (same value as the song-row swipe).
const COMMIT_FRACTION = 0.25;
const VELOCITY_THRESHOLD = 800;
// Unavailable direction: damped drag capped well short of the commit
// distance, so it can only ever rubber-band.
const RUBBER_BAND_FACTOR = 0.25;
const RUBBER_BAND_MAX = 72;
// Pan takes over after 12px horizontal; 12px vertical fails it so taps and
// vertical scrolls still work.
const TAP_SLOP = 12;
// Swap choreography (all withTiming; springs are only for the snap-back,
// same preset as the song-row swipe). On commit the text slides partway and
// holds — never fully off-screen, so a slow skip shows stale text instead of
// a blank block. The new text then parks on the opposite side and slides in.
const SWAP_HOLD_FRACTION = 0.4;
const SWAP_HOLD_OPACITY = 0.35;
const HOLD_MS = 180;
const SLIDE_IN_MS = 220;
const SNAP_BACK_SPRING = { damping: 20, stiffness: 300, mass: 0.6 } as const;
// Opacity snap-back and the reduce-motion crossfade (translation skipped,
// opacity only).
const SNAP_FADE_MS = 150;
const FADE_OUT_MS = 150;
const FADE_IN_MS = 200;
// Reduce-motion drag feedback: fade slightly toward the commit point.
const REDUCE_MOTION_DRAG_FADE = 0.4;
// No track change this long after a commit means the skip landed nowhere
// (failed, or resolved to the same track): ease the text back to rest.
const SWAP_TIMEOUT_MS = 900;

const triggerCommitHaptic = () => {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

type UseMiniplayerSwipeArgs = {
  skipToNext: () => void;
  skipToPreviousItem: () => void;
};

/**
 * Horizontal swipe on the miniplayer text block: left = next, right =
 * previous. Only the title/artist follow the finger (the artwork stays fixed
 * and the text block clips, so sliding text never overlaps either); the
 * controls stay put. On commit the text slides partway, holds, and the new
 * text slides in from the opposite side once the track lands. All motion runs
 * on the UI thread — the only JS hops are gesture begin/end (to pause the
 * marquee), the commit haptic, and the skip itself.
 */
export function useMiniplayerSwipe({
  skipToNext,
  skipToPreviousItem,
}: UseMiniplayerSwipeArgs) {
  const songId = usePlaybackStore((s) => s.currentSong?.id);
  const skipNextState = useSkipNextState();
  const skipPreviousState = useSkipPreviousState();
  const reduceMotion = useReducedMotion();
  const [gestureActive, setGestureActive] = useState(false);

  const translateX = useSharedValue(0);
  const opacitySV = useSharedValue(1);
  const cardWidthSV = useSharedValue(0);
  const textWidthSV = useSharedValue(0);
  const canNextSV = useSharedValue(true);
  const canPrevSV = useSharedValue(true);
  const reduceMotionSV = useSharedValue(false);
  const swapPendingSV = useSharedValue(false);
  const gestureActiveSV = useSharedValue(false);

  // JS-owned inputs mirrored for the worklet: availability flips and the
  // reduce-motion setting never re-create the gesture.
  useEffect(() => {
    canNextSV.value = skipNextState === "enabled";
    canPrevSV.value = skipPreviousState === "enabled";
    reduceMotionSV.value = reduceMotion;
  }, [
    skipNextState,
    skipPreviousState,
    reduceMotion,
    canNextSV,
    canPrevSV,
    reduceMotionSV,
  ]);

  // Set by the commit, consumed by the first track change after it. Any other
  // change (auto-advance, tapping a song elsewhere) leaves it at 0 and skips
  // the slide-in.
  const pendingDirRef = useRef<0 | SwipeDirection>(0);
  const prevSongIdRef = useRef<string | null | undefined>(undefined);
  const swapTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCommit = useCallback(
    (dir: SwipeDirection) => {
      pendingDirRef.current = dir;
      if (dir < 0) skipToNext();
      else skipToPreviousItem();
      if (swapTimeoutRef.current) clearTimeout(swapTimeoutRef.current);
      swapTimeoutRef.current = setTimeout(() => {
        swapTimeoutRef.current = null;
        pendingDirRef.current = 0;
        swapPendingSV.value = false;
        if (reduceMotionSV.value) {
          translateX.value = 0;
          opacitySV.value = withTiming(1, {
            duration: FADE_IN_MS,
            easing: Easing.out(Easing.quad),
            // The fallback IS the crossfade: it must run even with the
            // system reduce-motion setting on.
            reduceMotion: ReduceMotion.Never,
          });
        } else {
          translateX.value = withTiming(0, {
            duration: SLIDE_IN_MS,
            easing: Easing.out(Easing.quad),
          });
          opacitySV.value = withTiming(1, {
            duration: SLIDE_IN_MS,
            easing: Easing.out(Easing.quad),
          });
        }
      }, SWAP_TIMEOUT_MS);
    },
    [
      skipToNext,
      skipToPreviousItem,
      reduceMotionSV,
      swapPendingSV,
      translateX,
      opacitySV,
    ],
  );

  // The track changed after our commit: park the new text on the opposite
  // side, then slide it in fading up to full opacity.
  useEffect(() => {
    const prev = prevSongIdRef.current;
    prevSongIdRef.current = songId ?? null;
    if (prev === undefined) return;
    if (prev === (songId ?? null)) return;
    const dir = pendingDirRef.current;
    if (dir === 0) return;
    pendingDirRef.current = 0;
    if (swapTimeoutRef.current) {
      clearTimeout(swapTimeoutRef.current);
      swapTimeoutRef.current = null;
    }
    swapPendingSV.value = false;
    if (reduceMotionSV.value) {
      translateX.value = 0;
      opacitySV.value = withTiming(1, {
        duration: FADE_IN_MS,
        easing: Easing.out(Easing.quad),
        // The crossfade-in is intended motion: exempt it from the system
        // reduce-motion setting (translation stays off in this mode).
        reduceMotion: ReduceMotion.Never,
      });
      return;
    }
    const blockWidth = textWidthSV.value;
    if (blockWidth <= 0) {
      translateX.value = 0;
      opacitySV.value = 1;
      return;
    }
    translateX.value = -dir * blockWidth * SWAP_HOLD_FRACTION;
    opacitySV.value = SWAP_HOLD_OPACITY;
    translateX.value = withTiming(0, {
      duration: SLIDE_IN_MS,
      easing: Easing.out(Easing.quad),
    });
    opacitySV.value = withTiming(1, {
      duration: SLIDE_IN_MS,
      easing: Easing.out(Easing.quad),
    });
  }, [songId, reduceMotionSV, swapPendingSV, textWidthSV, translateX, opacitySV]);

  useEffect(
    () => () => {
      if (swapTimeoutRef.current) clearTimeout(swapTimeoutRef.current);
    },
    [],
  );

  const onCardLayout = useCallback(
    (event: LayoutChangeEvent) => {
      cardWidthSV.value = event.nativeEvent.layout.width;
    },
    [cardWidthSV],
  );

  const onTextBlockLayout = useCallback(
    (event: LayoutChangeEvent) => {
      textWidthSV.value = event.nativeEvent.layout.width;
    },
    [textWidthSV],
  );

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-TAP_SLOP, TAP_SLOP])
        .failOffsetY([-TAP_SLOP, TAP_SLOP])
        .onStart(() => {
          "worklet";
          gestureActiveSV.value = true;
          runOnJS(setGestureActive)(true);
        })
        .onUpdate((event) => {
          "worklet";
          // A swap animation owns the text until the track lands; a new
          // gesture during the window is ignored, never fought with.
          if (swapPendingSV.value) return;
          const tx = event.translationX;
          if (reduceMotionSV.value) {
            // Opacity only: fade slightly toward the commit point, never
            // translate.
            const commitDist = cardWidthSV.value * COMMIT_FRACTION;
            const progress =
              commitDist > 0 ? Math.min(Math.abs(tx) / commitDist, 1) : 0;
            opacitySV.value = 1 - progress * REDUCE_MOTION_DRAG_FADE;
            return;
          }
          const canGo = tx < 0 ? canNextSV.value : canPrevSV.value;
          if (canGo) {
            translateX.value = tx;
          } else {
            const damped = tx * RUBBER_BAND_FACTOR;
            translateX.value = Math.max(
              -RUBBER_BAND_MAX,
              Math.min(RUBBER_BAND_MAX, damped),
            );
          }
          // Fade from the settled translation (post rubber-band) so an
          // unavailable direction barely dims; full hold fade at the hold
          // point keeps the commit seamless.
          const fadeRange = textWidthSV.value * SWAP_HOLD_FRACTION;
          const progress =
            fadeRange > 0
              ? Math.min(Math.abs(translateX.value) / fadeRange, 1)
              : 0;
          opacitySV.value = 1 - progress * (1 - SWAP_HOLD_OPACITY);
        })
        .onEnd((event, success) => {
          "worklet";
          if (swapPendingSV.value) return;
          const reduceMotion = reduceMotionSV.value;
          if (!success) {
            if (!reduceMotion) {
              translateX.value = withSpring(0, SNAP_BACK_SPRING);
            }
            opacitySV.value = withTiming(1, {
              duration: SNAP_FADE_MS,
              easing: Easing.out(Easing.quad),
            });
            return;
          }
          const tx = event.translationX;
          const vx = event.velocityX;
          const cardWidth = cardWidthSV.value;
          const dir: SwipeDirection =
            tx < 0 || (tx === 0 && vx < 0) ? -1 : 1;
          const canGo = dir < 0 ? canNextSV.value : canPrevSV.value;
          const farEnough =
            cardWidth > 0 && Math.abs(tx) > cardWidth * COMMIT_FRACTION;
          // The fling must agree with the drag direction: a drag one way
          // released with opposite velocity never commits.
          const fastEnough =
            Math.abs(vx) > VELOCITY_THRESHOLD &&
            (vx < 0 ? -1 : 1) === dir;
          const blockWidth = textWidthSV.value;
          if (
            cardWidth > 0 &&
            blockWidth > 0 &&
            canGo &&
            (farEnough || fastEnough)
          ) {
            swapPendingSV.value = true;
            runOnJS(triggerCommitHaptic)();
            if (reduceMotion) {
              // Opacity crossfade only: out now, back in when the track lands.
              opacitySV.value = withTiming(
                0,
                {
                  duration: FADE_OUT_MS,
                  // The crossfade-out is intended motion: exempt it from the
                  // system reduce-motion setting.
                  reduceMotion: ReduceMotion.Never,
                },
                (finished) => {
                  "worklet";
                  if (finished) runOnJS(handleCommit)(dir);
                },
              );
            } else {
              // Slide partway and hold (still showing the old text) until the
              // track lands; the skip fires once the hold settles.
              translateX.value = withTiming(
                dir * blockWidth * SWAP_HOLD_FRACTION,
                { duration: HOLD_MS, easing: Easing.out(Easing.quad) },
              );
              opacitySV.value = withTiming(
                SWAP_HOLD_OPACITY,
                { duration: HOLD_MS, easing: Easing.out(Easing.quad) },
                (finished) => {
                  "worklet";
                  if (finished) runOnJS(handleCommit)(dir);
                },
              );
            }
          } else {
            if (!reduceMotion) {
              translateX.value = withSpring(0, {
                ...SNAP_BACK_SPRING,
                velocity: vx,
              });
            }
            opacitySV.value = withTiming(1, {
              duration: SNAP_FADE_MS,
              easing: Easing.out(Easing.quad),
            });
          }
        })
        .onFinalize(() => {
          "worklet";
          // Guarded so plain taps (which never activate the pan) cost no
          // JS hop and never disturb the marquee.
          if (gestureActiveSV.value) {
            gestureActiveSV.value = false;
            runOnJS(setGestureActive)(false);
          }
        }),
    [
      canNextSV,
      canPrevSV,
      cardWidthSV,
      gestureActiveSV,
      handleCommit,
      reduceMotionSV,
      swapPendingSV,
      textWidthSV,
      translateX,
      opacitySV,
    ],
  );

  const swipeStyle = useAnimatedStyle(() => {
    "worklet";
    // Always explicit so the rest state can never inherit a stale opacity
    // or transform from a previous animation frame.
    return {
      transform: [{ translateX: translateX.value }],
      opacity: opacitySV.value,
    };
  });

  return { pan, swipeStyle, gestureActive, onCardLayout, onTextBlockLayout };
}
