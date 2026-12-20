import React, { useEffect, useMemo, useCallback, useState } from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { BottomSheetFlatList } from "@gorhom/bottom-sheet";
import Animated, { Easing, FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePlaybackStore, usePlayer } from "@/features/playback";
import TrackPlayer, { Event } from "@rntp/player";
import { useSmartQueueStore } from "../store/useSmartQueueStore";
import { useListQueueStore } from "../store/useListQueueStore";
import { Shuffle } from "lucide-react-native";
import type { PlaybackTrack } from "../types";
import { RNTPQueueItem } from "./PlayerQueueItem";
import { RNTPQueueHeader } from "./PlayerQueueHeader";
import { RNTPQueueFooter } from "./PlayerQueueFooter";
import {
  buildUpcomingRowModels,
  findRowIndexAfterActive,
  hasSameQueueDisplaySequence,
  shouldShowAddingMore,
  shouldShowQueueList,
  type UpcomingRowModel,
} from "../utils/queueDrawerHelpers";
import { isManualSource } from "../utils/playOrder";
import { syncPlaylistPlayOrderAfterDrawerMove } from "../services/playlistReorder";
import {
  syncListPlayOrderAfterDrawerMove,
  topUpActiveListResolveWindow,
} from "../services/listQueueService";
import { topUpActivePlaylistResolveWindow } from "../services/playlistPendingService";
import {
  getCachedQueueSnapshot,
  setCachedQueueSnapshot,
} from "../utils/queueSnapshotCache";

// --- Main Drawer Component ---

// Shared crossfade curve for the skeleton-to-list swap: calm ease-out,
// opacity only, no springs.
const CROSSFADE_EASING = Easing.out(Easing.quad);
const CROSSFADE_MS = 200;

// Static placeholder until the list is ready: same row geometry as the real
// rows (76px: py-2 + py-1 + 52px artwork), a section-label bar up top, no
// images, no subscriptions. Twelve rows fill the 92%-snap body to ~1000dp
// with no gap below. Absolutely positioned so the crossfade never shifts
// layout: the list lays out the full body while the skeleton fades above it.
const SKELETON_ROWS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

function QueueListSkeleton() {
  return (
    <Animated.View
      exiting={FadeOut.duration(CROSSFADE_MS).easing(CROSSFADE_EASING)}
      className="absolute inset-0 px-4"
      pointerEvents="none"
    >
      <View className="mb-2 h-4 w-24 rounded bg-white/5" />
      {SKELETON_ROWS.map((row) => (
        <View key={row} className="py-2">
          <View className="flex-row items-center py-1">
            <View className="mr-3 h-[52px] w-[52px] rounded-md bg-white/5" />
            <View className="flex-1">
              <View className="h-[18px] w-2/3 rounded bg-white/5" />
              <View className="mt-0.5 h-4 w-1/3 rounded bg-white/5" />
            </View>
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

export const PlayerQueueDrawer = React.memo(function PlayerQueueDrawer() {
  const currentSong = usePlaybackStore((s) => s.currentSong);
  const currentTrack = usePlaybackStore((s) => s.currentTrack);
  const queueRevision = usePlaybackStore((s) => s.queueRevision);
  const trackMap = usePlaybackStore((s) => s.trackMap);
  const queueType = usePlaybackStore((s) => s.queueType);
  const insets = useSafeAreaInsets();

  const smartTracks = useSmartQueueStore((s) => s.tracks);
  const listEntries = useListQueueStore((s) => s.entries);
  const { toggleShuffle } = usePlayer();
  const isShuffleEnabled = usePlaybackStore((state) => state.shuffleEnabled);

  // Song-identity tap: find this row's song in the LIVE queue after the
  // active item (nth occurrence for duplicates). Gone means stale — refresh
  // instead of acting on a shifted position.
  const handlePressTrack = useCallback(
    async (mediaId: string, occurrence: number) => {
      try {
        const liveQueue = await TrackPlayer.getQueue();
        const liveActiveIndex =
          await TrackPlayer.getActiveMediaItemIndex();
        const liveIndex = findRowIndexAfterActive(
          liveQueue,
          liveActiveIndex,
          mediaId,
          occurrence,
        );
        if (liveIndex === -1) {
          usePlaybackStore.getState().notifyQueueUpdate();
          return;
        }
        if (liveActiveIndex === null || liveActiveIndex === undefined) {
          await TrackPlayer.skipToIndex(liveIndex);
          await TrackPlayer.play();
          return;
        }
        if (liveIndex === liveActiveIndex + 1) {
          // skipToIndex, not skipToNext: the tapped row plays, never its
          // neighbor.
          await TrackPlayer.skipToIndex(liveIndex);
          await TrackPlayer.play();
        } else {
          const destinationIndex = liveActiveIndex + 1;
          await TrackPlayer.moveMediaItem(liveIndex, destinationIndex);
          await TrackPlayer.skipToIndex(destinationIndex);
          await TrackPlayer.play();
          // Each arm no-ops unless its own mode is active.
          await syncPlaylistPlayOrderAfterDrawerMove();
          await syncListPlayOrderAfterDrawerMove();
        }
      } catch (e) {
        console.error("[PlayerQueueDrawer] Failed to skip/move track:", e);
      }
    },
    [],
  );

  // Seeded from the last-known snapshot: first paint already shows the
  // queue and the mount fetch below reconciles silently (same display
  // sequence → hasSameQueueDisplaySequence keeps the array, no re-render,
  // no pop-in).
  const [queue, setQueue] = useState<PlaybackTrack[]>(
    () => (getCachedQueueSnapshot()?.queue as PlaybackTrack[] | undefined) ?? [],
  );
  // First fetch settled: until then the empty list is "unknown", not "empty",
  // so the empty state stays hidden on a cold open (no wrong flash).
  const [hasFetched, setHasFetched] = useState(false);
  const [activeIndex, setActiveIndex] = useState(
    () => getCachedQueueSnapshot()?.activeIndex ?? 0,
  );

  // The list mounts two frames after open so the sheet animation's first
  // frames stay clean; header + footer paint immediately. Double rAF (not
  // InteractionManager, which would wait out the whole sheet spring).
  const [listReady, setListReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (!cancelled) setListReady(true);
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);

  // Song-identity remove: same live lookup as tap. Gone means stale.
  const handleRemoveTrack = useCallback(
    async (mediaId: string, occurrence: number) => {
      try {
        const liveQueue = await TrackPlayer.getQueue();
        const liveActiveIndex =
          await TrackPlayer.getActiveMediaItemIndex();
        const liveIndex = findRowIndexAfterActive(
          liveQueue,
          liveActiveIndex,
          mediaId,
          occurrence,
        );
        if (liveIndex === -1) {
          usePlaybackStore.getState().notifyQueueUpdate();
          return;
        }
        await TrackPlayer.removeMediaItem(liveIndex);
        usePlaybackStore.getState().notifyQueueUpdate();
        // Removing upcoming songs frees window slots (removing every one
        // must not strand playback at the end of the live queue). Each
        // no-ops outside its own mode.
        topUpActiveListResolveWindow();
        topUpActivePlaylistResolveWindow();
      } catch (e) {
        console.error("[PlayerQueueDrawer] Failed to remove track:", e);
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    const fetchQueue = async () => {
      try {
        // Independent bridge calls — one round trip, not two.
        const [q, rawIdx] = await Promise.all([
          TrackPlayer.getQueue(),
          TrackPlayer.getActiveMediaItemIndex(),
        ]);
        const idx = rawIdx ?? 0;
        if (cancelled) return;
        // Seed the next open before adopting: the cache always holds the
        // freshest fetched snapshot.
        setCachedQueueSnapshot({ queue: q, activeIndex: idx });
        setActiveIndex(idx);
        // A refetch that yields the same song sequence with the same
        // artwork keeps the previous array identity: no state change, no
        // memo invalidation, no row re-renders. New thumbnails (e.g. after
        // a correction swaps youtubeId-derived artwork) adopt the new array.
        setQueue((prev) =>
          hasSameQueueDisplaySequence(prev, q) ? prev : (q as PlaybackTrack[]),
        );
      } finally {
        // Attempted (success or failure): an empty list is now really empty.
        if (!cancelled) setHasFetched(true);
      }
    };
    fetchQueue();

    const sub = TrackPlayer.addEventListener(
      Event.MediaItemTransition,
      fetchQueue,
    );

    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [queueRevision]);

  const nextQueue = useMemo(() => {
    return queue.slice(activeIndex);
  }, [queue, activeIndex]);

  const queueHeaderTrack = useMemo(
    () => nextQueue[0] ?? currentTrack,
    [nextQueue, currentTrack],
  );
  const upcomingQueue = useMemo(() => nextQueue.slice(1), [nextQueue]);

  // Leading manual block (playNext/addToQueue picks) within the upcoming
  // queue. Native items lose custom props, so sources come from trackMap by
  // mediaId — no native calls, one memo over the already-fetched queue.
  const manualCount = useMemo(() => {
    let count = 0;
    for (const item of upcomingQueue) {
      const source = item.mediaId ? trackMap[item.mediaId]?.source : undefined;
      if (!isManualSource(source)) break;
      count++;
    }
    return count;
  }, [upcomingQueue, trackMap]);

  const isRadio = queueType === "radio";
  // Native order is the play order (shuffle is app-owned now), so headers
  // only split radio queues — playlist, list, and manual queues list Up
  // next. List songs are never labeled radio.
  const showManualHeader = isRadio && manualCount > 0;
  const showRadioHeader =
    isRadio &&
    manualCount < upcomingQueue.length &&
    upcomingQueue.length > 0;
  const showUpNextHeader = !isRadio && upcomingQueue.length > 0;

  const showAddingMore = useMemo(
    () =>
      shouldShowAddingMore({
        queueType,
        upcomingCount: upcomingQueue.length,
        smartTracks,
        listEntries,
      }),
    [queueType, upcomingQueue.length, smartTracks, listEntries],
  );

  const ListHeaderComponent = useMemo(
    () => <RNTPQueueHeader currentTrack={queueHeaderTrack} />,
    [queueHeaderTrack],
  );

  const ListFooterComponent = useMemo(
    () => <RNTPQueueFooter visible={showAddingMore} />,
    [showAddingMore],
  );

  const ListEmptyComponent = useMemo(
    () =>
      !hasFetched || showAddingMore ? null : (
        <Text className="py-3 text-center text-xs text-white/40">
          Nothing up next
        </Text>
      ),
    [hasFetched, showAddingMore],
  );

  // --- Memoized Render Functions for FlatList ---

  // Row models (key, identity, occurrence, section label) built in one pass.
  // Stable unless the upcoming list, the manual count, or a header flag
  // actually changes — renderItem/keyExtractor below never see the queue.
  const rowModels = useMemo(
    () =>
      buildUpcomingRowModels(upcomingQueue, {
        showManualHeader,
        showRadioHeader,
        showUpNextHeader,
        manualCount,
      }),
    [
      upcomingQueue,
      showManualHeader,
      showRadioHeader,
      showUpNextHeader,
      manualCount,
    ],
  );

  const renderRNTPItem = useCallback(
    ({ item: model }: { item: UpcomingRowModel<PlaybackTrack> }) => (
      <RNTPQueueItem
        model={model}
        onPressTrack={handlePressTrack}
        onRemoveTrack={handleRemoveTrack}
      />
    ),
    [handlePressTrack, handleRemoveTrack],
  );

  const rntpQueueKeyExtractor = useCallback(
    (model: UpcomingRowModel<PlaybackTrack>) => model.key,
    [],
  );

  // The footer only exists to hold Shuffle (playlist/list queues only), so
  // radio and manual queues render no footer bar at all.
  const showQueueFooter =
    (currentSong || nextQueue.length > 0) &&
    (queueType === "playlist" || queueType === "list");

  return (
    <View className="flex-1 bg-[#0a0a0a]">
      {/* Header Section */}
      <View className="px-5 pt-3 pb-2 flex-row items-center justify-between">
        <Text className="text-[22px] font-bold tracking-tight text-white py-1">
          Queue
        </Text>
      </View>

      {/* Content Section: the list mounts once the animation gate passes
          AND data is ready (seeded rows show at the gate; a true cold start
          holds the skeleton until the fetch lands). Crossfade, no layout
          shift: the exiting skeleton is absolutely positioned. No
          getItemLayout: rows vary in height (section labels). */}
      <View className="flex-1">
        {shouldShowQueueList(listReady, hasFetched, queue.length) ? (
          <Animated.View
            entering={FadeIn.duration(CROSSFADE_MS).easing(CROSSFADE_EASING)}
            className="flex-1"
          >
            <BottomSheetFlatList
              className="flex-1"
              data={rowModels}
              keyExtractor={rntpQueueKeyExtractor}
              contentContainerStyle={{
                paddingHorizontal: 16,
                // No footer bar: the list itself clears the bottom inset.
                paddingBottom: showQueueFooter ? 16 : 16 + insets.bottom,
              }}
              showsVerticalScrollIndicator={false}
              ListHeaderComponent={ListHeaderComponent}
              ListFooterComponent={ListFooterComponent}
              ListEmptyComponent={ListEmptyComponent}
              renderItem={renderRNTPItem}
              initialNumToRender={8}
              maxToRenderPerBatch={6}
              windowSize={5}
            />
          </Animated.View>
        ) : (
          <QueueListSkeleton />
        )}
      </View>

      {/* Footer Action Bar (Shuffle only; see showQueueFooter above):
          bottom padding clears the system nav/gesture area (the sheet
          sets no bottomInset, so the footer owns it). */}
      {showQueueFooter && (
        <View
          className="flex-row gap-3 border-t border-white/10 bg-[#0a0a0a] p-4"
          style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
        >
          <TouchableOpacity
            onPress={toggleShuffle}
            activeOpacity={0.8}
            className={`flex-1 flex-row items-center justify-center gap-2.5 rounded-xl h-[52px] bg-white/5`}
          >
            <Shuffle size={20} color={isShuffleEnabled ? "#facc15" : "white"} />
            <Text
              className={`text-[15px] font-semibold ${isShuffleEnabled ? "text-yellow-400" : "text-white"}`}
            >
              Shuffle
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
});
