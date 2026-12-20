import { isAxiosError } from 'axios';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { usePlaybackStore } from '../../playback/store/usePlaybackStore';
import { isBackendSongId, useLyrics } from '../hooks/useLyrics';
import { useLyricsViewStore } from '../store/useLyricsViewStore';
import type { SyncedLine } from '../types';
import { ActiveLineTracker } from './ActiveLineTracker';
import {
  LyricsEmptyState,
  LyricsErrorState,
  LyricsInstrumentalState,
  LyricsLoadingState,
} from './LyricsStates';
import { PlainLyrics } from './PlainLyrics';
import { SyncedLyrics } from './SyncedLyrics';

// Stable empty-list identity for the no-synced-branches (the tracker only
// mounts when real lines exist, so this never drives a lookup).
const NO_LINES: SyncedLine[] = [];

// After a tap-to-seek, stale progress polls (up to one 250ms tick old) must
// not snap the active line back before the seek lands.
const SEEK_SETTLE_MS = 400;

type LyricsViewProps = {
  songId: string;
  accentColor: string;
};

/**
 * Lyrics container for the full-player hero: picks the synced list, the
 * plain text, or a state message. Holds the active line index (the tracker
 * updates it only when the line actually moves, so the list never
 * re-renders per progress tick). Fetches only while the view is open.
 */
export function LyricsView({ songId, accentColor }: LyricsViewProps) {
  // PlayerScreen mounts this only while the view is open; reading the flag
  // as well keeps "nothing is fetched while closed" true regardless.
  const visible = useLyricsViewStore((s) => s.visible);
  // Narrow status read: a temp id whose resolution FAILED must not hold
  // the loading skeleton forever (below), and nothing else here needs the
  // playback store — so subscribe to this one field only.
  const playbackStatus = usePlaybackStore((s) => s.status);
  const { data, isLoading, isError, error, refetch } = useLyrics(
    songId,
    visible,
  );
  const [activeIndex, setActiveIndex] = useState(-1);
  const seekSettleUntilRef = useRef(0);

  // New song: restart before the first line. The keyed list below remounts
  // at the top, which is the animation-free scroll-to-top.
  useEffect(() => {
    setActiveIndex(-1);
    seekSettleUntilRef.current = 0;
  }, [songId]);

  // Hidden: drop the held index. The tracker is unmounted while hidden, so
  // the held index goes stale — keeping it would flash the stale row's
  // highlight on reopen and glide from it. Resetting to -1 lets the first
  // real index after reopen snap straight to the current line.
  useEffect(() => {
    if (!visible) {
      setActiveIndex(-1);
      seekSettleUntilRef.current = 0;
    }
  }, [visible]);

  const reduceMotion = useReducedMotion();
  const listEntering = reduceMotion ? undefined : FadeIn.duration(220);

  const handleRetry = useCallback(() => {
    void refetch();
  }, [refetch]);

  // Tap-to-seek: move the highlight immediately and hold the tracker off
  // for one settle window so a stale poll cannot snap it back.
  const handleSelectLine = useCallback((index: number) => {
    seekSettleUntilRef.current = Date.now() + SEEK_SETTLE_MS;
    setActiveIndex(index);
  }, []);

  // Optimistic `temp_…` track: no fetch fired (useLyrics gates on the
  // backend id). While resolution is pending show the loading skeleton;
  // when it FAILED (store status 'error') show the empty state instead of
  // a skeleton that can never resolve.
  if (!isBackendSongId(songId)) {
    return playbackStatus === 'error' ? (
      <LyricsEmptyState />
    ) : (
      <LyricsLoadingState />
    );
  }

  if (isLoading) return <LyricsLoadingState />;

  if (isError || !data) {
    // Unknown song reads as no-lyrics (retrying a 404 cannot help); every
    // other failure — including transient 503s — offers a retry. Neither
    // toasts: requestPolicy silences this endpoint globally.
    if (error && isAxiosError(error) && error.response?.status === 404) {
      return <LyricsEmptyState />;
    }
    if (isError) return <LyricsErrorState onRetry={handleRetry} />;
    return null;
  }

  const lines = data.synced ?? NO_LINES;
  if (lines.length > 0) {
    return (
      <View className="flex-1">
        {/* Tracker mounts only while visible: the crossfaded hero keeps
            this view mounted underneath artwork, and a hidden view must
            not poll progress or move the active index. */}
        {visible && (
          <ActiveLineTracker
            lines={lines}
            onChange={setActiveIndex}
            activeIndex={activeIndex}
            seekSettleUntilRef={seekSettleUntilRef}
          />
        )}
        {/* Entering-only fade on the keyed remount per song (no exiting):
            the previous song's list never stays visible (loading state
            covers the gap), the new one fades in over ~220ms. */}
        <Animated.View
          key={`list-fade-${songId}`}
          entering={listEntering}
          style={{ flex: 1 }}
        >
          <SyncedLyrics
            key={songId}
            lines={lines}
            activeIndex={activeIndex}
            visible={visible}
            onSelectLine={handleSelectLine}
            accentColor={accentColor}
          />
        </Animated.View>
      </View>
    );
  }
  // Keyed by song so the scroll offset resets when the track changes.
  if (data.plain) return <PlainLyrics key={songId} text={data.plain} />;
  if (data.status === 'instrumental') return <LyricsInstrumentalState />;
  return <LyricsEmptyState />;
}
