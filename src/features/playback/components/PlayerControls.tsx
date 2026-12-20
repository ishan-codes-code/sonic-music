import React, { memo, useCallback, useEffect } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import {
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  PlusCircle,
  Repeat,
  Timer,
} from "lucide-react-native";
import { Icon } from "@/components/ui/icon";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { usePlaybackStore, type Song } from "@/features/playback";
import { PlayerSeek } from "./PlayerSeek";
import { PlaybackLoadingIndicator } from "./PlaybackLoadingIndicator";
import { AnimatedPressable } from "@/components/AnimatedPressable";
import { MarqueeText } from "@/components/MarqueeText";
import { useBottomSheet } from "@/features/drawer";
import type { ExtendedRepeatMode } from "../types";
import { SleepTimerDrawer } from "./SleepTimerDrawer";
import { useSkipNextState } from "../hooks/useSkipNextState";
import AddToPlaylistDrawer from "@/features/library/components/AddToPlaylistDrawer";

/**
 * Next button with its own availability subscription: queue/repeat/radio
 * changes re-render only this memoized leaf, never the whole controls.
 * Disabled (dimmed) at a true end; a subtle loader while radio refills.
 */
const SkipNextButton = memo(function SkipNextButton({
  onNext,
}: {
  onNext: () => void;
}) {
  const state = useSkipNextState();
  return (
    <AnimatedPressable
      onPress={onNext}
      disabled={state !== "enabled"}
      disabledOpacity={0.35}
      scaleTo={0.88}
      feedback="timing"
      accessibilityLabel="Next track"
      style={SKIP_BUTTON_STYLE}
      pressableStyle={ICON_BUTTON_PRESSABLE_STYLE}
    >
      {state === "loading" ? (
        <PlaybackLoadingIndicator color="white" size={24} />
      ) : (
        <Icon
          as={SkipForward}
          className="text-foreground fill-foreground"
          size={28}
        />
      )}
    </AnimatedPressable>
  );
});

// Icon-button target: 44px minimum, pressable fills the scaled wrapper.
// (AnimatedPressable drops className, so layout rides on style objects.)
const ICON_BUTTON_STYLE = {
  width: 44,
  height: 44,
  alignItems: "center",
  justifyContent: "center",
} as const;
const ICON_BUTTON_PRESSABLE_STYLE = {
  width: "100%",
  height: "100%",
  alignItems: "center",
  justifyContent: "center",
} as const;
const SKIP_BUTTON_STYLE = {
  width: 48,
  height: 48,
  alignItems: "center",
  justifyContent: "center",
} as const;
// Edge-alignment geometry (the column is PlayerScreen's px-7 content box):
// title text starts at the column's left edge, so the outer transport
// buttons shift outward by their icon inset ((44 − 22) / 2 = 11) to put
// the Repeat/SleepTimer glyph edges on the same line — the 44px touch
// targets keep their size, they just overhang into the screen padding.
// The + button's 26px glyph insets (44 − 26) / 2 = 9, compensated alike.
const OUTER_LEFT_BUTTON_STYLE = {
  ...ICON_BUTTON_STYLE,
  marginLeft: -11,
} as const;
const OUTER_RIGHT_BUTTON_STYLE = {
  ...ICON_BUTTON_STYLE,
  marginRight: -11,
} as const;
const PLUS_BUTTON_STYLE = { ...ICON_BUTTON_STYLE, marginRight: -9 } as const;
// Absolute fill: the outgoing and incoming icons stack exactly, so the
// crossfade never shifts layout inside the fixed 72px circle.
const PLAY_ICON_CROSSFADE_STYLE = {
  position: "absolute",
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  alignItems: "center",
  justifyContent: "center",
} as const;
// Active toggles read through accent color + heavier stroke (2.25 vs 1.75)
// + accessibilityState.selected — no state dot any more.

interface PlayerControlsProps {
  currentSong: Song;
  isPlaying: boolean;
  status: string;
  onToggle: () => void;
  onNext: () => void;
  onPrev: () => void;
  repeatMode: ExtendedRepeatMode;
  onToggleRepeat: () => void;
  animatedStyle?: any;
  /** Palette-derived accent (contrast-guarded, falls back to white). */
  accentColor: string;
  /** Lyrics view open: shows the artwork thumbnail + pauses marquees. */
  lyricsVisible?: boolean;
  /** Forced-cache artwork URI for the lyrics-mode thumbnail. */
  artworkUri?: string | null;
}

export const PlayerControls = memo(function PlayerControls({
  currentSong,
  isPlaying,
  status,
  onToggle,
  onNext,
  onPrev,
  repeatMode,
  onToggleRepeat,
  animatedStyle,
  accentColor,
  lyricsVisible = false,
  artworkUri,
}: PlayerControlsProps) {
  const { open } = useBottomSheet();
  const sleepTimer = usePlaybackStore((state) => state.sleepTimer);
  const reduceMotion = useReducedMotion();

  // Lyrics-mode artwork thumbnail: mounted at fixed width (never animated
  // per frame — that would re-measure the marquee every frame), opacity
  // fades in over ~220ms. Hidden state unmounts it entirely.
  const thumbOpacity = useSharedValue(0);
  useEffect(() => {
    thumbOpacity.value = !lyricsVisible
      ? 0
      : reduceMotion
        ? 1
        : withTiming(1, { duration: 220 });
  }, [lyricsVisible, reduceMotion, thumbOpacity]);
  const thumbStyle = useAnimatedStyle(() => ({
    opacity: thumbOpacity.value,
  }));
  const titleEntering = reduceMotion ? undefined : FadeIn.duration(200);

  // Every repeat mode except off is active. The glyph never swaps: the
  // standard Repeat icon always renders, and the active state reads through
  // the accent color, a heavier stroke, and selected accessibility state.
  const repeatActive = repeatMode !== "off";

  const handleOpenAddToPlaylist = useCallback(() => {
    if (currentSong) {
      open(
        <AddToPlaylistDrawer
          songId={currentSong.id}
          title={currentSong.trackName}
          subtitle={currentSong.artists?.map((a: any) => a.name).join(", ")}
          image={currentSong.image}
        />,
        ["55%", "82%"],
      );
    }
  }, [currentSong, open]);

  const handleOpenSleepTimer = useCallback(() => {
    open(<SleepTimerDrawer />, ["62%"]);
  }, [open]);

  return (
    <Animated.View className="w-full pt-2" style={animatedStyle}>
      {/* 1. Meta Info & Action Row */}
      <View className="mb-2 flex-row items-center justify-between">
        {lyricsVisible && (
          <Animated.View style={[thumbStyle, { marginRight: 12 }]}>
            {artworkUri ? (
              <Image
                source={{ uri: artworkUri }}
                cachePolicy="memory-disk"
                contentFit="cover"
                style={{ width: 44, height: 44, borderRadius: 8 }}
              />
            ) : (
              <View className="h-11 w-11 items-center justify-center rounded-lg bg-white/10">
                <Music size={20} color="#FFFFFF" opacity={0.6} />
              </View>
            )}
          </Animated.View>
        )}
        <View className="flex-1 pr-2.5">
          {/* Entering-only fade per song (no exiting — those blank the hero
              on screen unmount). Marquees pause while lyrics are open. */}
          <Animated.View
            key={`title-fade-${currentSong.id}`}
            entering={titleEntering}
          >
            <MarqueeText
              key={`title-${currentSong.id}`}
              text={currentSong.trackName}
              className="font-display text-[23px] leading-[29px] text-foreground"
              paused={lyricsVisible}
            />
          </Animated.View>
          {/* Margin outside MarqueeText: inside the masked copies it would
              shift the line down within the fixed mask height and clip
              descenders. */}
          <View className="mt-1">
            <Animated.View
              key={`artist-fade-${currentSong.id}`}
              entering={titleEntering}
            >
              <MarqueeText
                key={`artist-${currentSong.id}`}
                text={currentSong.artists?.map((a: any) => a.name).join(", ") ?? ""}
                className="font-sans-medium text-[15px] text-foreground/70"
                paused={lyricsVisible}
              />
            </Animated.View>
          </View>
        </View>

        <View className="flex-row items-center gap-4">

          <AnimatedPressable
            onPress={handleOpenAddToPlaylist}
            scaleTo={0.92}
            feedback="timing"
            accessibilityLabel="Add to playlist"
            style={PLUS_BUTTON_STYLE}
            pressableStyle={ICON_BUTTON_PRESSABLE_STYLE}
          >
            <Icon
              as={PlusCircle}
              className="text-foreground opacity-80"
              size={26}
              strokeWidth={1.75}
            />
          </AnimatedPressable>
        </View>
      </View>

      {/* 2. Seek Bar */}
      <View className="mt-3.5">
        <PlayerSeek />
      </View>

      {/* 3. Main Playback Controls */}
      <View className="mt-3.5 flex-row items-center justify-between">
        <AnimatedPressable
          onPress={onToggleRepeat}
          scaleTo={0.92}
          feedback="timing"
          accessibilityLabel={`Repeat: ${repeatMode}`}
          accessibilityState={{ selected: repeatActive }}
          style={OUTER_LEFT_BUTTON_STYLE}
          pressableStyle={ICON_BUTTON_PRESSABLE_STYLE}
        >
          <Animated.View key={repeatMode} entering={FadeIn.duration(180)}>
            <Icon
              as={Repeat}
              // Dynamic hex via color prop when active (className can't take
              // it); inactive keeps the muted theme class. Never both.
              color={repeatActive ? accentColor : undefined}
              className={repeatActive ? undefined : "text-muted-foreground"}
              size={22}
              strokeWidth={repeatActive ? 2.25 : 1.75}
            />
          </Animated.View>
        </AnimatedPressable>

        <AnimatedPressable
          onPress={onPrev}
          scaleTo={0.88}
          feedback="timing"
          accessibilityLabel="Previous track"
          style={SKIP_BUTTON_STYLE}
          pressableStyle={ICON_BUTTON_PRESSABLE_STYLE}
        >
          <Icon
            as={SkipBack}
            className="text-foreground fill-foreground"
            size={28}
          />
        </AnimatedPressable>

        <AnimatedPressable
          onPress={onToggle}
          pressableStyle={{
            width: 68,
            height: 68,
            borderRadius: 34,
            backgroundColor: "white",
            alignItems: "center",
            justifyContent: "center",
          }}
          scaleTo={0.9}
          feedback="timing"
          disabled={status === "loading"}
        >
          {status === "loading" ? (
            <PlaybackLoadingIndicator color="black" size={32} />
          ) : (
            <Animated.View
              key={isPlaying ? "pause" : "play"}
              entering={FadeIn.duration(150)}
              exiting={FadeOut.duration(150)}
              style={PLAY_ICON_CROSSFADE_STYLE}
            >
              {isPlaying ? (
                <Icon as={Pause} className="text-black fill-black" size={28} />
              ) : (
                <Icon
                  as={Play}
                  className="text-black fill-black ml-0.5"
                  size={28}
                />
              )}
            </Animated.View>
          )}
        </AnimatedPressable>

        <SkipNextButton onNext={onNext} />

        <AnimatedPressable
          onPress={handleOpenSleepTimer}
          scaleTo={0.92}
          feedback="timing"
          accessibilityLabel="Open sleep timer"
          accessibilityState={{ selected: !!sleepTimer }}
          style={OUTER_RIGHT_BUTTON_STYLE}
          pressableStyle={ICON_BUTTON_PRESSABLE_STYLE}
        >
          <Icon
            as={Timer}
            color={sleepTimer ? accentColor : undefined}
            className={sleepTimer ? undefined : "text-muted-foreground"}
            size={22}
            strokeWidth={sleepTimer ? 2.25 : 1.75}
          />
        </AnimatedPressable>
      </View>
    </Animated.View>
  );
});
