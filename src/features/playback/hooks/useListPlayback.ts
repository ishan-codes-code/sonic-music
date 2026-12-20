import TrackPlayer from "@rntp/player";
import { useCallback } from "react";
import {
  cancelSmartQueueWork,
  resetSmartQueueRadio,
} from "../services/smartQueueService";
import { cancelPlaylistResolution } from "../services/playlistPendingService";
import {
  applyListReorder,
  cancelListQueueWork,
  ensureListEntryInserted,
  getActiveListRun,
  isListRunCurrent,
  isListRunJoinable,
  listRunCoversIndex,
  markListEntryReady,
  markListRunJoinable,
  resetListQueue,
  resolveListEntry,
  setListPlayOrder,
  startListRun,
  topUpListResolveWindow,
} from "../services/listQueueService";
import { usePlaybackStore } from "../store/usePlaybackStore";
import { useListQueueStore } from "../store/useListQueueStore";
import { createPlaybackTrack } from "../utils/playbackHelpers";
import { liveQueueSongIds } from "../services/playlistReorder";
import { nearestReadyIndex } from "../utils/streamHelpers";
import {
  buildListTrackPayload,
  planListTap,
  type ListQueueTrack,
} from "../utils/listQueue";
import {
  currentPlayOpId,
  nextPlayOpId,
  queueOpLock,
} from "../services/queueLock";
import {
  buildStartOrder,
  firstReadyInPlayOrder,
  planTapReshuffle,
  planToggleOff,
  planToggleOn,
  shuffleArray,
} from "../utils/playOrder";
import { isJobPollingCancelled } from "../services/pollingResolver";
import { toastImperative } from "@/features/Toast/utils/toastSingleton";
import type {
  PlaybackTrack,
  Song,
} from "../types";

// ── List playback: playList / skip / shuffle toggle ────────────
// Albums, remote collections, and mixes. Rows carry metadata but no stream
// URL, so each one resolves through the shared single-song pipeline, as a
// list mode that is not radio (no enrichment, no re-seed, no trim, unplayed
// songs never dropped). Lists play from the tapped song onwards: the run
// covers [startIndex, total), and the start track resolves first and plays
// immediately while the rest resolve one at a time in current play order.
// Ordering reuses the playOrder.ts planners through the shared reorder core.

export function useListPlayback(deps: {
  ensureSetup: () => Promise<boolean>;
  tryRebuild: (rebuild: () => Promise<void>) => Promise<void>;
  ensureNativeQueue: (
    rebuild: () => Promise<void>,
    isCurrent: () => boolean,
  ) => Promise<boolean>;
}) {
  const { ensureSetup, tryRebuild, ensureNativeQueue } = deps;

  // ── List: Play ───────────────────────────────────────────────
  // Resolves the start track, plays it immediately, and resolves the rest
  // of the run in the background. Unplayable rows (no identity) are
  // skipped always; failed rows are skipped and retry on tap.
  const playList = useCallback(
    async (
      tracks: readonly ListQueueTrack[],
      startIndex: number = 0,
      listId: string,
      opts?: { allowExternalId?: boolean },
    ) => {
      if (!tracks.length) return;

      const store = usePlaybackStore.getState();
      const opId = nextPlayOpId();
      const isCurrent = () => currentPlayOpId() === opId;
      const clampedIndex = Math.max(0, Math.min(startIndex, tracks.length - 1));
      // Shuffle is read once, up front: a toggle landing mid-load only flips
      // the setting (the incoming queue is not playing yet) and is applied
      // once the run is joinable below.
      const shuffleStart = store.shuffleEnabled;
      const payloads = tracks.map((track) =>
        buildListTrackPayload(track, {
          allowExternalId: opts?.allowExternalId ?? true,
        }),
      );
      const firstTrack = tracks[clampedIndex];

      try {
        store.setOptimisticSong({
          id: `${listId}:${clampedIndex}`,
          trackName: firstTrack.title,
          artists: [{ name: firstTrack.artist }],
          image: firstTrack.artwork ?? null,
          duration: Number(firstTrack.duration) || 0,
        } as any);
        store.setStatus("loading");

        // Both calls: reset alone does not bump the radio generation, so an
        // in-flight handoff (or radio) fetch could otherwise init + commit
        // stale tracks into the new queue after this reset.
        cancelSmartQueueWork();
        resetSmartQueueRadio();
        cancelPlaylistResolution();
        cancelListQueueWork();
        resetListQueue();
        store.setQueueType("list");
        store.setListMeta({ listId, total: tracks.length });
        store.clearPlaylistMeta();
        // ✅ Clear lock on hard reset
        queueOpLock.current = Promise.resolve();

        const ok = await ensureSetup();
        // Superseded during setup: stay silent — the error belongs to no live op.
        if (!isCurrent()) return;
        if (!ok) {
          store.setError("Player setup failed");
          return;
        }

        // Track the run from here: every background resolution below aborts
        // when another list (or a single play/playlist/stop/switch)
        // supersedes it. The run publishes for tap-joining only once the
        // initial queue has settled (see markListRunJoinable below).
        const run = startListRun(
          listId,
          tracks.length,
          clampedIndex,
          payloads,
          buildStartOrder(tracks.length, clampedIndex, shuffleStart, Math.random),
          tracks.map((track) => ({
            songId: track.songId,
            youtubeId: track.youtubeId,
            trackKey: track.trackKey,
          })),
        );
        const isRunCurrent = () => isListRunCurrent(run) && isCurrent();

        // Covered + resolvable entries wait in the store (skip availability
        // and the drawer footer read them); unplayable rows never enter, so
        // they can never hold the UI in a loading state.
        useListQueueStore.getState().initEntries(
          payloads
            .map((payload, index) => ({ payload, index }))
            .filter(
              ({ payload, index }) =>
                payload !== null && index >= run.startIndex,
            )
            .map(({ index }) => index),
        );

        // Start-track resolution, falling back past unplayable and failed
        // rows: shuffled starts scan play order from rank 1 (rank 0 is the
        // tapped start); unshuffled starts scan onwards, then back towards
        // the tap — never before it (lists play from the tap onwards).
        const failedFlags = new Array(tracks.length).fill(false);
        const usableNow = () =>
          payloads.map(
            (payload, index) =>
              payload !== null &&
              !failedFlags[index] &&
              index >= run.startIndex,
          );
        const pickFirst = (): number | null => {
          const usable = usableNow();
          if (usable[clampedIndex]) return clampedIndex;
          const next = shuffleStart
            ? firstReadyInPlayOrder(run.playOrder, usable, 1)
            : nearestReadyIndex(usable, clampedIndex + 1);
          return next === -1 ? null : next;
        };
        const pickNext = (): number | null => {
          const usable = usableNow();
          const next = shuffleStart
            ? firstReadyInPlayOrder(run.playOrder, usable, 1)
            : nearestReadyIndex(usable, effectiveStart + 1);
          return next === -1 ? null : next;
        };

        let effectiveStart = clampedIndex;
        let attemptedAny = false;
        let startSong: Song | null = null;
        let startTrack: PlaybackTrack | null = null;
        let jobToastShown = false;
        let fallbackToastShown = false;
        try {
          let candidate = pickFirst();
          while (candidate !== null) {
            effectiveStart = candidate;
            attemptedAny = true;
            try {
              const resolved = await resolveListEntry(run, candidate, {
                isCurrent,
                onJob: () => {
                  if (jobToastShown) return;
                  jobToastShown = true;
                  toastImperative.show({
                    type: "info",
                    text1: "Downloading track...",
                  });
                },
              });
              if (!isRunCurrent()) return;
              startSong = resolved.song;
              startTrack = await createPlaybackTrack(
                resolved.song,
                resolved.playbackToken,
              );
              if (!isRunCurrent()) return;
              store.addTrackToMap(startTrack);
              break;
            } catch (e) {
              // A superseded start track sets no error, no toast, and clears
              // no pending job — the fallback below writes all three.
              if (
                !isCurrent() ||
                !isListRunCurrent(run) ||
                isJobPollingCancelled(e)
              ) {
                return;
              }
              console.warn("[playList] Start track failed, falling back:", e);
              failedFlags[candidate] = true;
              candidate = pickNext();
              if (candidate !== null && !fallbackToastShown) {
                fallbackToastShown = true;
                toastImperative.show({
                  type: "error",
                  text1:
                    "Couldn't download that track — playing the next available one.",
                });
              }
            }
          }
        } finally {
          if (isCurrent()) store.setPendingJobId(null);
        }
        if (!isRunCurrent()) return;

        if (!startSong || !startTrack) {
          // Nothing will load: publish so taps join (or toast) instead of
          // rebuilding into the same state. A toggle that landed mid-load
          // only flipped the setting, so rebuild the play order from the
          // current setting. Entries here just failed (or are unplayable),
          // so there is nothing to resolve in the background — taps retry.
          markListRunJoinable(run);
          setListPlayOrder(
            run,
            buildStartOrder(
              tracks.length,
              effectiveStart,
              usePlaybackStore.getState().shuffleEnabled,
              Math.random,
            ),
          );
          if (attemptedAny) {
            // The pending job (if any) was already cleared in the finally above.
            store.setError("Couldn't download this track. Try again in a bit.");
            toastImperative.show({
              type: "error",
              text1: "Couldn't download this track.",
            });
          } else {
            store.setError("This collection has no playable tracks right now.");
          }
          return;
        }

        // The start settled (tapped, random, or fallback): publish the final
        // play order — settled start first, the rest shuffled when shuffle
        // started on. Identity otherwise, so the order below is today's.
        if (shuffleStart) {
          setListPlayOrder(
            run,
            buildStartOrder(tracks.length, effectiveStart, true, Math.random),
          );
        }

        const loadList = async () => {
          await TrackPlayer.setMediaItems([startTrack as PlaybackTrack], 0);
          await TrackPlayer.play();
        };

        await tryRebuild(loadList);
        if (!(await ensureNativeQueue(loadList, isCurrent))) {
          // Stale: a newer op (or stop) owns the store — stay silent.
          if (!isCurrent()) return;
          console.warn(
            "[usePlayer] playList: native queue still empty after recreate retries",
          );
          store.setError("Couldn't start playback. Tap the song to try again.");
          return;
        }

        if (isCurrent()) {
          store.setCurrentSong(startSong, startTrack);
          store.setDuration(startSong.duration);
          // The actual backend stream URL — never a guessed path.
          store.setStream(startSong.streamUrl);
        }
        // The initial queue landed: the resolved start track is truly ready
        // now, and taps may join entry pipelines instead of rebuilding.
        // Both calls no-op on a superseded run.
        markListEntryReady(run, effectiveStart, startSong.id);
        markListRunJoinable(run);
        if (isCurrent()) store.notifyQueueUpdate();

        // The next few songs in play order resolve ahead without blocking
        // playback; each slots into the native queue as it completes. The
        // window tops itself up from here (transitions, taps, toggles…).
        topUpListResolveWindow(run);

        // A toggle that landed mid-load only flipped the setting (the
        // incoming queue was not playing yet). Apply it now that the run is
        // joinable and the queue has settled. The setting is re-checked
        // inside the reorder locks so a toggle racing this apply wins
        // deterministically instead of diverging setting from order.
        if (isRunCurrent() && usePlaybackStore.getState().shuffleEnabled !== shuffleStart) {
          try {
            await applyListReorder(
              run,
              (items, activeIndex, playOrder) => {
                const enabled = usePlaybackStore.getState().shuffleEnabled;
                if (enabled === shuffleStart) return null;
                return enabled
                  ? planToggleOn({
                      items,
                      activeIndex,
                      playOrder,
                      rand: Math.random,
                    })
                  : planToggleOff({ items, activeIndex, playOrder });
              },
              "delayed shuffle",
            );
          } catch (error) {
            console.error("[playList] delayed shuffle error:", error);
          }
          // The order may have changed under the running loop: re-aim it.
          topUpListResolveWindow(run);
        }
      } catch (error) {
        if (isJobPollingCancelled(error)) return;
        // Superseded: no error — the newer op owns the store now.
        if (!isCurrent()) return;
        console.error("[playList]", error);
        store.setError("Failed to play this collection");
      }
    },
    [ensureSetup, ensureNativeQueue, tryRebuild],
  );

  // ── List: Skip to a list position ──────────────────────────────
  // Resolution-aware skip for lists, whose rows resolve after the queue is
  // built: live copies skip by song identity, waiting/resolving/failed rows
  // join the entry's pipeline (never a duplicate resolve or insertion) and
  // skip once the copy lands. With shuffle on, the tapped song plays and
  // every other list song is reshuffled after it. Falls back to a full list
  // rebuild when the live queue no longer belongs to this list run, the run
  // does not cover the tap (lists play from the tap onwards), or the run's
  // initial queue has not settled yet.
  const skipToListIndex = useCallback(
    async (
      tracks: readonly ListQueueTrack[],
      listIndex: number,
      listId: string,
      opts?: { allowExternalId?: boolean },
    ) => {
      const store = usePlaybackStore.getState();
      const target = tracks[listIndex];
      if (!target) return;

      const run = getActiveListRun();
      if (
        !run ||
        run.listId !== listId ||
        !isListRunJoinable(run) ||
        !listRunCoversIndex(run, listIndex)
      ) {
        await playList(tracks, listIndex, listId, opts);
        return;
      }

      // Live snapshot for the tap planner (robust against shifts); the run
      // is re-checked after the read — a superseding start rebuilds below.
      const queue = (await TrackPlayer.getQueue()) as PlaybackTrack[];
      if (!isListRunCurrent(run)) {
        await playList(tracks, listIndex, listId, opts);
        return;
      }
      const payload = buildListTrackPayload(target, {
        allowExternalId: opts?.allowExternalId ?? true,
      });
      const action = planListTap({
        runCovers: true,
        resolvable: payload !== null,
        entryStatus:
          useListQueueStore
            .getState()
            .entries.find((entry) => entry.listIndex === listIndex)?.status ??
          null,
        listIndex,
        liveSongIds: liveQueueSongIds(queue),
        songId: run.songIds[listIndex] || null,
      });

      if (action.action === "rebuild") {
        await playList(tracks, listIndex, listId, opts);
        return;
      }
      if (action.action === "unplayable") {
        toastImperative.show({
          type: "info",
          text1: "This track isn't available right now.",
        });
        return;
      }

      const skipToLiveSong = async (songId: string): Promise<boolean> => {
        try {
          const liveQueue = (await TrackPlayer.getQueue()) as PlaybackTrack[];
          const nativeIndex = liveQueueSongIds(liveQueue).findIndex(
            (id) => id === songId,
          );
          if (nativeIndex === -1) return false;
          await ensureSetup();
          await TrackPlayer.skipToIndex(nativeIndex);
          await TrackPlayer.play();
          return true;
        } catch (e) {
          console.error("[skipToListIndex] skip error:", e);
          return false;
        }
      };

      // Shuffle-on tap follow-up: the tapped song is current now — reshuffle
      // every other list song after it (manuals stay right after it).
      // Shuffle-off taps keep today's order untouched. The setting is
      // re-checked inside the reorder locks so a toggle racing the tap wins
      // deterministically instead of diverging setting from order.
      const reshuffleAfterTap = async () => {
        // Fresh read: `store` was captured at tap entry, before the awaits
        // above — a toggle racing the tap must not be missed here (the
        // callback below re-checks inside the locks as the final word).
        if (!usePlaybackStore.getState().shuffleEnabled) return;
        try {
          await applyListReorder(
            run,
            (items, activeIndex, playOrder) =>
              usePlaybackStore.getState().shuffleEnabled
                ? planTapReshuffle({
                    items,
                    activeIndex,
                    playOrder,
                    rand: Math.random,
                  })
                : null,
            "tap reshuffle",
          );
        } catch (error) {
          console.error("[skipToListIndex] reshuffle error:", error);
        }
      };

      try {
        if (action.action === "skip-live") {
          // A miss means the queue drifted (manual removal) — rebuild from here.
          if (await skipToLiveSong(action.songId)) {
            await reshuffleAfterTap();
            // New current song (and maybe a new order): re-aim the window.
            topUpListResolveWindow(run);
            return;
          }
          await playList(tracks, listIndex, listId, opts);
          return;
        }

        // Waiting, resolving, inserting, or failed: join the entry pipeline
        // (a tap racing the background work awaits the same operation — one
        // resolve, one insertion), then skip to the inserted track.
        toastImperative.show({
          type: "info",
          text1:
            action.action === "resolve-then-skip" &&
            useListQueueStore
              .getState()
              .entries.find((entry) => entry.listIndex === listIndex)?.status ===
              "failed"
              ? "Retrying download..."
              : "Downloading track...",
        });
        try {
          const track = await ensureListEntryInserted(run, listIndex, {
            // The tap owns no play op: the pending-job pointer clears with
            // the run instead (see finally below).
            isCurrent: () => isListRunCurrent(run),
          });
          if (!isListRunCurrent(run)) return;
          if (!(await skipToLiveSong(track.song.id))) {
            await playList(tracks, listIndex, listId, opts);
          } else {
            await reshuffleAfterTap();
            topUpListResolveWindow(run);
          }
        } finally {
          // Ours to clear only while the run still owns the store — a
          // superseding list may have set its own pending job.
          if (isListRunCurrent(run)) store.setPendingJobId(null);
        }
      } catch (error) {
        if (isJobPollingCancelled(error)) return;
        console.error("[skipToListIndex]", error);
        if (isListRunCurrent(run)) store.setPendingJobId(null);
        // The tapped entry just failed: it holds no window slot anymore.
        topUpListResolveWindow(run);
        toastImperative.show({
          type: "error",
          text1: "Couldn't download this track.",
        });
      }
    },
    [ensureSetup, playList],
  );

  // ── Shuffle: app-owned play order for lists ────────────────────
  // Same setting as playlists (shared header + drawer buttons); native
  // shuffle is never used. Toggling with no list playing only flips the
  // setting; mid-list it reorders the items already queued (moveMediaItem
  // steps only — the active item is never touched) and mirrors the result
  // into the run's play order for waiting inserts.
  const toggleListShuffle = useCallback(async () => {
    const store = usePlaybackStore.getState();
    const nextState = !store.shuffleEnabled;
    store.setShuffleEnabled(nextState);
    if (store.queueType !== "list" || !store.listMeta) return;
    const run = getActiveListRun();
    if (
      !run ||
      run.listId !== store.listMeta.listId ||
      !isListRunJoinable(run)
    ) {
      return;
    }
    try {
      await applyListReorder(
        run,
        (items, activeIndex, playOrder) =>
          nextState
            ? planToggleOn({
                items,
                activeIndex,
                playOrder,
                rand: Math.random,
              })
            : planToggleOff({ items, activeIndex, playOrder }),
        nextState ? "shuffle on" : "shuffle off",
        // Empty native queue: no moves — but the order still follows the
        // flip (a full shuffle, with nothing to anchor on, or identity) so
        // waiting inserts and background picks resolve in the order asked
        // for. Serialized with the moves above: last toggle wins.
        () => {
          const identity = Array.from(
            { length: run.playOrder.length },
            (_, i) => i,
          );
          return nextState ? shuffleArray(identity, Math.random) : identity;
        },
      );
    } catch (error) {
      console.error("[usePlayer] toggleListShuffle reorder error:", error);
    }
    // The play order changed: the window now follows the new order.
    topUpListResolveWindow(run);
  }, []);

  return { playList, skipToListIndex, toggleListShuffle };
}
