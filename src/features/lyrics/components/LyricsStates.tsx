import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Music } from 'lucide-react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

// Seven skeleton bars at staggered widths, roughly one screen of lines.
const SKELETON_WIDTHS = [0.92, 0.78, 0.85, 0.64, 0.88, 0.72, 0.58];
const PULSE_MS = 800;

/** Loading state: skeleton bars with an opacity pulse (static under reduce motion). */
export function LyricsLoadingState() {
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(0.45);

  useEffect(() => {
    pulse.value = reduceMotion
      ? 0.6
      : withRepeat(withTiming(1, { duration: PULSE_MS }), -1, true);
    return () => cancelAnimation(pulse);
  }, [pulse, reduceMotion]);

  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <Animated.View
      style={pulseStyle}
      className="flex-1 justify-center gap-4 px-7"
    >
      {SKELETON_WIDTHS.map((width) => (
        <View
          key={`skeleton-${width}`}
          style={{ width: `${width * 100}%` }}
          className="h-6 rounded-md bg-white/15"
        />
      ))}
    </Animated.View>
  );
}

/** `none` status or unknown song: nothing to show, no retry (retrying a 404 cannot help). */
export function LyricsEmptyState() {
  return (
    <View className="flex-1 items-center justify-center px-8">
      <Text className="text-center font-sans-medium text-[17px] text-white/80">
        No lyrics for this song
      </Text>
    </View>
  );
}

/** Instrumental tracks: no lines by definition. */
export function LyricsInstrumentalState() {
  return (
    <View className="flex-1 items-center justify-center gap-3 px-8">
      <Music size={40} color="white" opacity={0.4} />
      <Text className="text-center font-sans-medium text-[17px] text-white/80">
        Instrumental
      </Text>
    </View>
  );
}

/** Load failure (including transient 503s): inline message + retry. Never a toast. */
export function LyricsErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <View className="flex-1 items-center justify-center gap-4 px-8">
      <Text className="text-center font-sans-medium text-[17px] text-white/80">
        {"Couldn't load lyrics"}
      </Text>
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel="Retry loading lyrics"
        className="rounded-full bg-white px-5 py-2.5"
      >
        <Text className="font-sans-semibold text-[15px] text-black">Retry</Text>
      </Pressable>
    </View>
  );
}
