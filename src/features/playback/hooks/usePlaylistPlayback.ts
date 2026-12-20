import TrackPlayer from "@rntp/player";
import { useCallback } from "react";
import { resolveStream } from "../api/playbackApi";
import {
  cancelSmartQueueWork,
  resetSmartQueueRadio,
} from "../services/smartQueueService";
import {
  cancelListQueueWork,
  handleListQueueMediaTransition,
  resetListQueue,
} from "../services/listQueueService";
import { usePlaybackStore } from "../store/usePlaybackStore";
import { useJobStore } from "../store/useJobStore";
import { createPlaybackTrack } from "../utils/playbackHelpers";
import {
  hasUsableStreamUrl,
  nearestReadyIndex,
  normalizeJobId,
  partitionPlaylistTracks,
} from "../utils/streamHelpers";
import {
  ensurePlaylistEntryInserted,
  getActivePlaylistRun,
  getPlaylistEntryState,
  isPlaylistRunCurrent,
  isPlaylistRunJoinable,
  markPlaylistEntryReady,
  markPlaylistRunJoinable,
  resolvePlaylistEntry,
  resolvePlaylistEntriesInBackground,
  setPlaylistPlayOrder,
  startPlaylistRun,
  type PlaylistPendingDeps,
} from "../services/playlistPendingService";
import {
  applyPlaylistReorder,
  liveQueueSongIds,
} from "../services/playlistReorder";
import {
  currentPlayOpId,
  nextPlayOpId,
  queueOpLock,
} from "../services/queueLock";
import {
  buildStartOrder,
  isManualSource,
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
  PlaylistTrack,
  Song,
} from "../types";

// ── Playlist playback: playPlaylist / skip / shuffle toggle ──────
// Split from usePlayer (move only). Owns the production pending-track
// deps for startPlaylistRun.

// Production effects for playlist pending-track pipelines: on-demand
// download start (POST /song/play { songId } — 'ready' without polling,
// 'job' registered + polled), job registration, track building, track-map
// mirror + queue revision, and the live queue snapshot/insert calls.
const playlistPendingDeps: PlaylistPendingDeps<Song, PlaybackTrack> = {
  resolveDownload: (songId, callbacks) =>
    resolveStream(
      { songId },
      { onJob: callbacks.onJob, shouldAbort: callbacks.shouldAbort },
    ),
  registerJob: (jobId, songId) =>
    useJobStore.getState().addJob(jobId, { payload: { songId } }),
  createTrack: (song, playbackToken) =>
    createPlaybackTrack(song, playbackToken),
  addTrackToMap: (track) => usePlaybackStore.getState().addTrackToMap(track),
  getLiveQueueSnapshot: async () => {
    const [queue, activeIndex] = await Promise.all([
      TrackPlayer.getQueue(),
      TrackPlayer.getActiveMediaItemIndex(),
    ]);
    const { trackMap } = usePlaybackStore.getState();
    return {
      items: (queue as PlaybackTrack[]).map((item) => ({
        songId: item.mediaId ?? item.song?.id ?? null,
        manual: isManualSource(
          item.mediaId ? trackMap[item.mediaId]?.source : undefined,
        ),
      })),
      activeIndex: activeIndex ?? null,
    };
  },
  insertNativeTrack: async (position, track) => {
    await TrackPlayer.insertMediaItem(position, track as any);
  },
  notifyQueueUpdate: () => usePlaybackStore.getState().notifyQueueUpdate(),
  // Radio-handoff re-checks (joinable publish + entry failures change the
  // remaining count without any track transition). Wired here so the
  // pending-track service stays free of the handoff import (no cycle).
  notifyRunJoinable: () => {
    void handleListQueueMediaTransition();
  },
  notifyEntryFailed: () => {
    void handleListQueueMediaTransition();
  },
};

export function usePlaylistPlayback(deps: {
  ensureSetup: () => Promise<boolean>;
  tryRebuild: (rebuild: () => Promise<void>) => Promise<void>;
  ensureNativeQueue: (
    rebuild: () => Promise<void>,
    isCurrent: () => boolean,
  ) => Promise<boolean>;
}) {
  const { ensureSetup, tryRebuild, ensureNativeQueue } = deps;

  // ── Playlist: Play ───────────────────────────────────────────
  // Pending-track aware: ready tracks enqueue immediately in play order
  // (playlist order, or tapped/random first + shuffled rest when shuffle
  // started on) while missing-file tracks (streamUrl '' + jobId, with no
  // live job behind that id) start their downloads on demand through
  // POST /song/play { songId } — the start track awaited, the rest through
  // the resolve-ahead window in the background — and slot into the native
  // queue at their play-order positions as they complete. Empty URLs never
  // enter the native queue. Playlists without pending tracks (all R2
  // playlists) follow the pre-existing path exactly.
  const playPlaylist = useCallback(
    async (
      songs: PlaylistTrack[],
      startIndex: number = 0,
      playlistId: string,
      playbackToken?: string,
    ) => {
      if (!songs.length) return;

      const store = usePlaybackStore.getState();
      const opId = nextPlayOpId();
      const isCurrent = () => currentPlayOpId() === opId;
      const clampedIndex = Math.max(0, Math.min(startIndex, songs.length - 1));
      // Shuffle is read once, up front: a toggle landing mid-load only flips
      // the setting (the incoming queue is not playing yet) and is applied
      // once the run is joinable below.
      const shuffleStart = store.shuffleEnabled;

      // Partition once: playlist positions stay stable for the whole run.
      const partition = partitionPlaylistTracks(songs);
      const readyAt = new Array(songs.length).fill(false);
      for (const entry of partition.ready) readyAt[entry.index] = true;

      // The start position stays in playlist coordinates even when the tapped
      // track is pending: it resolves first, then playback begins there.
      let effectiveStart = clampedIndex;
      const firstSong = songs[clampedIndex];

      try {
        store.setOptimisticSong({
          id: firstSong.id,
          trackName: firstSong.trackName,
          artists: firstSong.artists,
          image: firstSong.image,
          duration: firstSong.duration,
        } as any);
        store.setStatus("loading");

        // Both calls: reset alone does not bump the radio generation, so an
        // in-flight handoff (or radio) fetch could otherwise init + commit
        // stale tracks into the new queue after this reset.
        cancelSmartQueueWork();
        resetSmartQueueRadio();
        cancelListQueueWork();
        resetListQueue();
        store.setQueueType("playlist");
        store.setPlaylistMeta({ playlistId, total: songs.length });
        store.clearListMeta();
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
        // when another playlist (or a single play/stop/switch) supersedes it.
        // The run publishes for tap-joining only once the initial queue has
        // settled (see markPlaylistRunJoinable below).
        const run = startPlaylistRun(
          playlistId,
          songs.length,
          partition.pending.map((entry) => ({
            playlistIndex: entry.index,
            songId: entry.track.id,
          })),
          playlistPendingDeps,
          {
            songIds: songs.map((song) => song.id),
            rowIdentities: songs.map((song) => ({
              songId: song.id,
              youtubeId: song.youtubeId,
              trackKey: song.trackKey,
            })),
            // Provisional: tapped start first, the rest shuffled when shuffle
            // started on. Republished from the settled start below (a failed
            // start track falls back to another song).
            playOrder: buildStartOrder(
              songs.length,
              clampedIndex,
              shuffleStart,
              Math.random,
            ),
          },
        );
        const isRunCurrent = () => isPlaylistRunCurrent(run) && isCurrent();

        let token = playbackToken ?? "";
        if (!token && partition.ready.length > 0) {
          try {
            // Any ready track yields the shared playlist token instantly —
            // prefer the start track when it is ready.
            const tokenSong = readyAt[effectiveStart]
              ? songs[effectiveStart]
              : partition.ready[0].track;
            const resolved = await resolveStream({ songId: tokenSong.id });
            token = resolved.playbackToken;
          } catch (e) {
            // Cancellation (e.g. a server switch tore down the queue) must
            // stop the playlist immediately: continuing would rebuild and play
            // stale tracks with an empty token after the reset.
            if (isJobPollingCancelled(e)) return;
            console.warn(
              "[playPlaylist] Could not pre-resolve first track token:",
              e,
            );
          }
        }
        if (!isRunCurrent()) return;

        // The window planner reads the run's entries + the live queue, so the
        // start track needs no exclusion: a resolved start holds its window
        // slot, a failed one slides past (tap retries), and a ready start
        // was never an entry.
        const resolveRestInBackground = () => {
          resolvePlaylistEntriesInBackground(run);
        };

        // Resolve-then-play when the start track is pending: the queue cannot
        // start on a track with no URL. Failures fall back to the nearest
        // ready track instead of failing the whole playlist.
        let startSong: Song = songs[effectiveStart];
        let startTrack: PlaybackTrack | null = null;
        if (!readyAt[effectiveStart]) {
          const startJobId = normalizeJobId(songs[effectiveStart].jobId);
          if (!startJobId) {
            // Unplayable (no URL, no job): fall back without polling.
            // Shuffled starts fall back in play order (past the failed
            // rank-0 start); unshuffled starts keep today's fallback exactly.
            const fallback = shuffleStart
              ? firstReadyInPlayOrder(run.playOrder, readyAt, 1)
              : nearestReadyIndex(readyAt, effectiveStart + 1);
            if (fallback === -1) {
              // Nothing will load: publish so taps join the background work
              // instead of rebuilding into the same state. A toggle that
              // landed mid-load only flipped the setting, so rebuild the play
              // order from the current setting before the background queue
              // starts resolving in it.
              markPlaylistRunJoinable(run);
              setPlaylistPlayOrder(
                run,
                buildStartOrder(
                  songs.length,
                  effectiveStart,
                  usePlaybackStore.getState().shuffleEnabled,
                  Math.random,
                ),
              );
              resolveRestInBackground();
              store.setError(
                "This playlist has no playable tracks right now.",
              );
              return;
            }
            effectiveStart = fallback;
            startSong = songs[effectiveStart];
          } else {
            // The track's jobId marks it pending but names no live job — the
            // real job id arrives via onJob once POST /song/play starts the
            // download ('ready' never sets the pointer). The starting op
            // owns the pointer, like the single-play path.
            toastImperative.show({
              type: "info",
              text1: "Downloading track...",
            });
            try {
              const resolved = await resolvePlaylistEntry(run, effectiveStart, {
                onJob: (jobId) => {
                  if (isCurrent()) store.setPendingJobId(jobId);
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
              // The entry marks ready only after the initial queue lands
              // (see below): until setMediaItems succeeds it is still
              // resolving, never ready.
            } catch (e) {
              // A superseded start track sets no error, no toast, and clears
              // no pending job — the fallback below writes all three.
              if (
                !isCurrent() ||
                !isPlaylistRunCurrent(run) ||
                isJobPollingCancelled(e)
              ) {
                return;
              }
              console.warn(
                "[playPlaylist] Start track failed, falling back:",
                e,
              );
              // Shuffled starts fall back in play order (past the failed
              // rank-0 start); unshuffled starts keep today's fallback exactly.
              const fallback = shuffleStart
                ? firstReadyInPlayOrder(run.playOrder, readyAt, 1)
                : nearestReadyIndex(readyAt, effectiveStart + 1);
              if (fallback === -1) {
                store.setPendingJobId(null);
                store.setError(
                  "Couldn't download this track. Try again in a bit.",
                );
                toastImperative.show({
                  type: "error",
                  text1: "Couldn't download this track.",
                });
                // The rest keep resolving in the background; the user can tap
                // them once they land. A toggle that landed while the start
                // track was downloading only flipped the setting, so rebuild
                // the play order from the current setting before the
                // background queue starts resolving in it. The failed start
                // keeps rank 0 — on retry it still lands first.
                markPlaylistRunJoinable(run);
                setPlaylistPlayOrder(
                  run,
                  buildStartOrder(
                    songs.length,
                    effectiveStart,
                    usePlaybackStore.getState().shuffleEnabled,
                    Math.random,
                  ),
                );
                resolveRestInBackground();
                return;
              }
              effectiveStart = fallback;
              startSong = songs[effectiveStart];
              toastImperative.show({
                type: "error",
                text1:
                  "Couldn't download that track — playing the next available one.",
              });
            } finally {
              if (isCurrent()) store.setPendingJobId(null);
            }
          }
        }
        if (!isRunCurrent()) return;

        // The start settled (tapped, random, or fallback): publish the final
        // play order — settled start first, the rest shuffled when shuffle
        // started on. Identity otherwise, so the order below is today's.
        if (shuffleStart) {
          setPlaylistPlayOrder(
            run,
            buildStartOrder(songs.length, effectiveStart, true, Math.random),
          );
        }

        // Assemble the native queue in play order: ready tracks plus the
        // resolved start track. Unplayable and still-pending tracks stay out.
        const ordered: { playlistIndex: number; track: PlaybackTrack }[] = [];
        for (const entry of partition.ready) {
          const track = await createPlaybackTrack(entry.track, token);
          if (!isRunCurrent()) return;
          store.addTrackToMap(track);
          ordered.push({ playlistIndex: entry.index, track });
        }
        if (startTrack) {
          ordered.push({ playlistIndex: effectiveStart, track: startTrack });
        }
        const playRank = new Map<number, number>(
          run.playOrder.map((playlistIndex, rank) => [playlistIndex, rank]),
        );
        ordered.sort((a, b) => {
          const rankA = playRank.get(a.playlistIndex);
          const rankB = playRank.get(b.playlistIndex);
          return (
            (rankA === undefined ? a.playlistIndex : rankA) -
            (rankB === undefined ? b.playlistIndex : rankB)
          );
        });
        const tracks = ordered.map((item) => item.track);
        const nativeStartIndex = ordered.findIndex(
          (item) => item.playlistIndex === effectiveStart,
        );

        const loadPlaylist = async () => {
          await TrackPlayer.setMediaItems(tracks, nativeStartIndex);
          await TrackPlayer.play();
        };

        await tryRebuild(loadPlaylist);
        if (!(await ensureNativeQueue(loadPlaylist, isCurrent))) {
          // Stale: a newer op (or stop) owns the store — stay silent.
          if (!isCurrent()) return;
          console.warn(
            "[usePlayer] playPlaylist: native queue still empty after recreate retries",
          );
          store.setError("Couldn't start playback. Tap the song to try again.");
          return;
        }

        if (isCurrent()) {
          store.setCurrentSong(startSong, tracks[nativeStartIndex] as any);
          store.setDuration(startSong.duration);
          // The actual backend stream URL — never a guessed path.
          store.setStream(startSong.streamUrl);
        }
        // The initial queue landed: a resolved start track is truly ready
        // now, and taps may join entry pipelines instead of rebuilding.
        // Both calls no-op on a superseded run.
        if (startTrack) markPlaylistEntryReady(run, effectiveStart);
        markPlaylistRunJoinable(run);
        if (isCurrent()) store.notifyQueueUpdate();

        // The next few songs in play order resolve ahead without blocking
        // playback; each one slots into the native queue (and queue
        // traversal) as it completes. The window tops itself up from here
        // (transitions, taps, toggles…).
        resolveRestInBackground();

        // A toggle that landed mid-load — including while the start track was
        // downloading — only flipped the setting (the incoming queue was not
        // playing yet). Apply it now that the run is joinable and the queue
        // has settled. The setting is re-checked inside the reorder locks so
        // a toggle racing this apply wins deterministically instead of
        // diverging setting from order.
        if (isRunCurrent() && usePlaybackStore.getState().shuffleEnabled !== shuffleStart) {
          try {
            await applyPlaylistReorder(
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
            console.error("[playPlaylist] delayed shuffle error:", error);
          }
          // The order may have changed under the running loop: re-aim it.
          resolvePlaylistEntriesInBackground(run);
        }
      } catch (error) {
        if (isJobPollingCancelled(error)) return;
        // Superseded: no error — the newer op owns the store now.
        if (!isCurrent()) return;
        console.error("[playPlaylist]", error);
        store.setError("Failed to play playlist");
      }
    },
    [ensureSetup, ensureNativeQueue, tryRebuild],
  );


  // ── Playlist: Skip to a playlist position ──────────────────────
  // Resolution-aware skip for playlists with pending tracks (and shuffled
  // playlists generally), where playlist positions and native queue indices
  // diverge. Ready tracks skip by song identity + occurrence (live queue
  // read — robust against shifts and duplicate songs); pending tracks join
  // the entry's in-flight pipeline (never a duplicate download or insertion)
  // and skip once it lands; failed tracks retry. With shuffle on, the tapped
  // song plays and every other playlist song is reshuffled after it. Falls
  // back to a full playlist rebuild when the live queue no longer belongs to
  // this playlist run, or the run's initial queue has not settled yet. Every
  // settled tap path re-aims the resolve-ahead window.
  const skipToPlaylistIndex = useCallback(
    async (
      songs: PlaylistTrack[],
      playlistIndex: number,
      playlistId: string,
      playbackToken?: string,
    ) => {
      const store = usePlaybackStore.getState();
      const target = songs[playlistIndex];
      if (!target) return;

      const run = getActivePlaylistRun<Song, PlaybackTrack>();
      if (
        !run ||
        run.playlistId !== playlistId ||
        !isPlaylistRunJoinable(run)
      ) {
        await playPlaylist(songs, playlistIndex, playlistId, playbackToken);
        return;
      }

      // Playlist songs are unique (backend unique index): the tapped song
      // has exactly one playlist copy in the queue. Manual copies carry
      // unique media ids, so they never match this lookup.
      const skipToLiveSong = async (songId: string): Promise<boolean> => {
        try {
          const queue = (await TrackPlayer.getQueue()) as PlaybackTrack[];
          const nativeIndex = liveQueueSongIds(queue).findIndex(
            (id) => id === songId,
          );
          if (nativeIndex === -1) return false;
          await ensureSetup();
          await TrackPlayer.skipToIndex(nativeIndex);
          await TrackPlayer.play();
          return true;
        } catch (e) {
          console.error("[skipToPlaylistIndex] skip error:", e);
          return false;
        }
      };

      // Shuffle-on tap follow-up: the tapped song is current now — reshuffle
      // every other playlist song after it (manuals stay right after it).
      // Shuffle-off taps keep today's order untouched. The setting is
      // re-checked inside the reorder locks so a toggle racing the tap wins
      // deterministically instead of diverging setting from order.
      const reshuffleAfterTap = async () => {
        // Fresh read: `store` was captured at tap entry, before the awaits
        // above — a toggle racing the tap must not be missed here (the
        // callback below re-checks inside the locks as the final word).
        if (!usePlaybackStore.getState().shuffleEnabled) return;
        try {
          await applyPlaylistReorder(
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
          console.error("[skipToPlaylistIndex] reshuffle error:", error);
        }
      };

      try {
        const entryState = getPlaylistEntryState(run, playlistIndex);
        if (hasUsableStreamUrl(target.streamUrl) || entryState === "ready") {
          // Ready now (or resolved since): skip by identity. A miss means
          // the queue drifted (manual removal) — rebuild from here.
          if (await skipToLiveSong(target.id)) {
            await reshuffleAfterTap();
            // New current song (and maybe a new order): re-aim the window.
            resolvePlaylistEntriesInBackground(run);
            return;
          }
          await playPlaylist(songs, playlistIndex, playlistId, playbackToken);
          return;
        }

        if (!normalizeJobId(target.jobId)) {
          toastImperative.show({
            type: "info",
            text1: "This track isn't available right now.",
          });
          return;
        }

        // Pending, resolving, inserting, or failed: join the entry pipeline
        // (a tap racing the background work awaits the same operation — one
        // resolve, one insertion), then skip to the inserted track. The
        // track's jobId marks it pending but names no live job — the real
        // job id arrives via onJob once POST /song/play starts the download
        // ('ready' never sets the pointer). Ours to clear only while the run
        // still owns the store — a superseding playlist may have set its own
        // pending job.
        toastImperative.show({
          type: "info",
          text1:
            entryState === "failed"
              ? "Retrying download..."
              : "Downloading track...",
        });
        try {
          const track = await ensurePlaylistEntryInserted(run, playlistIndex, {
            // The tap owns no play op: the pending-job pointer clears with
            // the run instead (see finally below).
            onJob: (jobId) => {
              if (isPlaylistRunCurrent(run)) store.setPendingJobId(jobId);
            },
          });
          if (!isPlaylistRunCurrent(run)) return;
          if (!(await skipToLiveSong(track.song.id))) {
            await playPlaylist(songs, playlistIndex, playlistId, playbackToken);
          } else {
            await reshuffleAfterTap();
            resolvePlaylistEntriesInBackground(run);
          }
        } finally {
          if (isPlaylistRunCurrent(run)) store.setPendingJobId(null);
        }
      } catch (error) {
        if (isJobPollingCancelled(error) || !isPlaylistRunCurrent(run)) return;
        console.error("[skipToPlaylistIndex]", error);
        if (isPlaylistRunCurrent(run)) store.setPendingJobId(null);
        // The tapped entry just failed: it holds no window slot anymore.
        resolvePlaylistEntriesInBackground(run);
        toastImperative.show({
          type: "error",
          text1: "Couldn't download this track.",
        });
      }
    },
    [ensureSetup, playPlaylist],
  );


  // ── Shuffle: app-owned play order ──────────────────────────────
  // One setting (shuffleEnabled) shared by the playlist header button and the
  // queue drawer button; kept until turned off or the app restarts (stop()
  // preserves it). Native shuffle is never used: the app decides the order
  // and the native queue is kept in that order, so the drawer shows what
  // really plays next. Toggling with no playlist playing only flips the
  // setting; mid-playlist it reorders the items already queued (moveMediaItem
  // steps only — the active item is never touched) and mirrors the result
  // into the run's play order for pending inserts.
  const toggleShuffle = useCallback(async () => {
    const store = usePlaybackStore.getState();
    const nextState = !store.shuffleEnabled;
    store.setShuffleEnabled(nextState);
    if (store.queueType !== "playlist" || !store.playlistMeta) return;
    const run = getActivePlaylistRun<Song, PlaybackTrack>();
    if (
      !run ||
      run.playlistId !== store.playlistMeta.playlistId ||
      !isPlaylistRunJoinable(run)
    ) {
      return;
    }
    try {
      await applyPlaylistReorder(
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
        // pending inserts and background picks resolve in the order asked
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
      console.error("[usePlayer] toggleShuffle reorder error:", error);
    }
    // The play order changed: the window now follows the new order.
    resolvePlaylistEntriesInBackground(run);
  }, []);

  return { playPlaylist, skipToPlaylistIndex, toggleShuffle };
}
