// --------------------------------------------------------------------------
// Tests for playlist pending-track pipelines: per-entry ownership, lifecycle
// states, tap-joining, retry, stale-run cancellation, play-order inserts,
// insert-chain exclusion for reorders, and the resolve-ahead window
// (width, advancement, out-of-window taps, ready skips, abort, shuffle).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/playback/services/playlistPendingService.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cancelPlaylistResolution,
  ensurePlaylistEntryInserted,
  getPlaylistEntryState,
  isPlaylistRunJoinable,
  markPlaylistRunJoinable,
  resolvePlaylistEntriesInBackground,
  resolvePlaylistEntryInBackground,
  setPlaylistPlayOrder,
  startPlaylistRun,
  withPlaylistInsertChain,
  type PlaylistPendingDeps,
  type PlaylistPendingResolved,
  type PlaylistRun,
} from './playlistPendingService';
import { PLAYLIST_RESOLVE_WINDOW } from '../utils/listQueue';
import { JobPollingCancelledError } from './jobCancellation';

interface FakeSong {
  id: string;
}

interface FakeTrack {
  mediaId: string;
  song: FakeSong;
}

type FakeDeps = PlaylistPendingDeps<FakeSong, FakeTrack>;

/** Yield one macrotask: drains every pending microtask, so pipelines run to quiescence. */
async function tick(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

/** Deterministic fake job id per song, keeping poll assertions readable. */
function jobIdForSong(songId: string): string {
  return songId.replace(/^song-/, 'job-');
}

interface MockHarness {
  deps: FakeDeps;
  /** Fake native queue (song ids in order). */
  nativeQueue: string[];
  /** Manual flags parallel to nativeQueue (missing entries read false). */
  nativeManual: boolean[];
  /** Fake active index (null = nothing playing). Tests assign directly. */
  activeIndex: number | null;
  /** Flag a live item as a manual pick. */
  markNativeManual: (index: number) => void;
  /** Completed inserts, in completion order. */
  inserts: { position: number; songId: string }[];
  /** Insert calls in call order; each stays pending until released/failed. */
  insertCalls: {
    position: number;
    songId: string;
    release: () => void;
    fail: (error: unknown) => void;
  }[];
  /** Download starts (POST /song/play), in call order — ready and job alike. */
  downloadCalls: { songId: string; shouldAbort: () => boolean }[];
  /** Poll phases, in start order — job downloads only; ready skips polling. */
  pollCalls: { jobId: string; songId: string; shouldAbort: () => boolean }[];
  registerJobCalls: { jobId: string; songId: string }[];
  notifications: { count: number };
  /** Later downloads for this song resolve 'ready' (no onJob, no poll). */
  setReady: (songId: string) => void;
  /** The next `count` download STARTS for this song reject (no onJob). */
  failNextStarts: (songId: string, count: number) => void;
  releasePoll: (jobId: string, songId: string) => void;
  failPoll: (jobId: string, error: unknown) => void;
}

function makeHarness(): MockHarness {
  const nativeQueue: string[] = [];
  const nativeManual: boolean[] = [];
  const inserts: MockHarness['inserts'] = [];
  const insertCalls: MockHarness['insertCalls'] = [];
  const downloadCalls: MockHarness['downloadCalls'] = [];
  const pollCalls: MockHarness['pollCalls'] = [];
  const registerJobCalls: MockHarness['registerJobCalls'] = [];
  const notifications = { count: 0 };
  const readySongs = new Set<string>();
  const startFailures = new Map<string, number>();
  const pendingPolls = new Map<
    string,
    {
      resolve: (value: PlaylistPendingResolved<FakeSong>) => void;
      reject: (error: unknown) => void;
    }
  >();
  const deps: FakeDeps = {
    resolveDownload: (songId, callbacks) => {
      downloadCalls.push({ songId, shouldAbort: callbacks.shouldAbort });
      const failuresLeft = startFailures.get(songId) ?? 0;
      if (failuresLeft > 0) {
        startFailures.set(songId, failuresLeft - 1);
        return Promise.reject(new Error('network down'));
      }
      if (readySongs.has(songId)) {
        return Promise.resolve({
          song: { id: songId },
          playbackToken: `token-${songId}`,
        });
      }
      const jobId = jobIdForSong(songId);
      // Synchronous, mirroring resolveStream: register-before-poll.
      callbacks.onJob(jobId);
      return new Promise<PlaylistPendingResolved<FakeSong>>(
        (resolve, reject) => {
          pollCalls.push({
            jobId,
            songId,
            shouldAbort: callbacks.shouldAbort,
          });
          pendingPolls.set(jobId, { resolve, reject });
        },
      );
    },
    registerJob: (jobId, songId) => {
      registerJobCalls.push({ jobId, songId });
    },
    createTrack: async (song) => ({ mediaId: song.id, song }),
    addTrackToMap: () => {},
    getLiveQueueSnapshot: async () => ({
      items: nativeQueue.map((songId, i) => ({
        songId,
        manual: nativeManual[i] ?? false,
      })),
      activeIndex: harness.activeIndex,
    }),
    insertNativeTrack: (position, track) =>
      new Promise<void>((resolve, reject) => {
        insertCalls.push({
          position,
          songId: track.song.id,
          release: () => {
            const at = Math.min(position, nativeQueue.length);
            nativeQueue.splice(at, 0, track.song.id);
            nativeManual.splice(at, 0, false);
            inserts.push({ position, songId: track.song.id });
            resolve();
          },
          fail: (error: unknown) => reject(error),
        });
      }),
    notifyQueueUpdate: () => {
      notifications.count += 1;
    },
  };

  const harness: MockHarness = {
    deps,
    nativeQueue,
    nativeManual,
    activeIndex: null,
    markNativeManual: (index: number) => {
      nativeManual[index] = true;
    },
    inserts,
    insertCalls,
    downloadCalls,
    pollCalls,
    registerJobCalls,
    notifications,
    setReady: (songId: string) => {
      readySongs.add(songId);
    },
    failNextStarts: (songId: string, count: number) => {
      startFailures.set(songId, count);
    },
    releasePoll: (jobId: string, songId: string) => {
      pendingPolls
        .get(jobId)
        ?.resolve({ song: { id: songId }, playbackToken: `token-${songId}` });
    },
    failPoll: (jobId: string, error: unknown) => {
      pendingPolls.get(jobId)?.reject(error);
    },
  };
  return harness;
}

function isCancelled(error: unknown): boolean {
  return error instanceof JobPollingCancelledError;
}

afterEach(() => {
  cancelPlaylistResolution();
});

describe('tap joins an in-flight background insertion', () => {
  test('background insertion followed by a tap of the same entry', async () => {
    const h = makeHarness();
    const run = startPlaylistRun(
      'pl',
      1,
      [{ playlistIndex: 0, songId: 'song-0' }],
      h.deps,
    );
    markPlaylistRunJoinable(run);
    assert.equal(getPlaylistEntryState(run, 0), 'pending');

    resolvePlaylistEntryInBackground(run, 0);
    await tick();
    assert.equal(getPlaylistEntryState(run, 0), 'resolving');

    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(getPlaylistEntryState(run, 0), 'inserting');
    assert.equal(h.insertCalls.length, 1);

    // Tap while the insertion is held pending: joins, never duplicates.
    const tap = ensurePlaylistEntryInserted(run, 0);
    await tick();
    assert.equal(h.pollCalls.length, 1);
    assert.equal(h.registerJobCalls.length, 1);
    assert.equal(h.insertCalls.length, 1);
    assert.equal(getPlaylistEntryState(run, 0), 'inserting');

    h.insertCalls[0].release();
    const track = await tap;
    assert.equal(track.song.id, 'song-0');
    assert.equal(getPlaylistEntryState(run, 0), 'ready');
    assert.deepEqual(h.nativeQueue, ['song-0']);
    assert.equal(h.notifications.count, 1);
  });

  test('two simultaneous taps of the same pending entry', async () => {
    const h = makeHarness();
    const run = startPlaylistRun(
      'pl',
      1,
      [{ playlistIndex: 0, songId: 'song-0' }],
      h.deps,
    );
    markPlaylistRunJoinable(run);

    const tapA = ensurePlaylistEntryInserted(run, 0);
    const tapB = ensurePlaylistEntryInserted(run, 0);
    assert.equal(h.pollCalls.length, 1);
    assert.equal(h.registerJobCalls.length, 1);

    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 1);

    h.insertCalls[0].release();
    const [trackA, trackB] = await Promise.all([tapA, tapB]);
    assert.ok(trackA === trackB);
    assert.equal(getPlaylistEntryState(run, 0), 'ready');
    assert.deepEqual(h.nativeQueue, ['song-0']);
  });

  test('no duplicate native insertion for one entry', async () => {
    const h = makeHarness();
    const run = startPlaylistRun(
      'pl',
      1,
      [{ playlistIndex: 0, songId: 'song-0' }],
      h.deps,
    );
    markPlaylistRunJoinable(run);

    // Background and tap start together: exactly one poll, one insertion.
    resolvePlaylistEntryInBackground(run, 0);
    const tap = ensurePlaylistEntryInserted(run, 0);
    assert.equal(h.pollCalls.length, 1);

    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 1);

    h.insertCalls[0].release();
    const track = await tap;
    await tick();
    assert.equal(track.song.id, 'song-0');
    assert.equal(h.pollCalls.length, 1);
    assert.equal(h.insertCalls.length, 1);
    assert.equal(getPlaylistEntryState(run, 0), 'ready');
  });
});

describe('insertion failure and retry', () => {
  test('insertion failure followed by retry', async () => {
    const h = makeHarness();
    const run = startPlaylistRun(
      'pl',
      1,
      [{ playlistIndex: 0, songId: 'song-0' }],
      h.deps,
    );
    markPlaylistRunJoinable(run);

    const first = ensurePlaylistEntryInserted(run, 0);
    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(getPlaylistEntryState(run, 0), 'inserting');

    h.insertCalls[0].fail(new Error('insert boom'));
    await assert.rejects(first, /insert boom/);
    // Never falsely ready: failure releases ownership for a retry.
    assert.equal(getPlaylistEntryState(run, 0), 'failed');
    assert.deepEqual(h.nativeQueue, []);
    assert.equal(h.notifications.count, 0);

    const retry = ensurePlaylistEntryInserted(run, 0);
    await tick();
    assert.equal(h.pollCalls.length, 2);
    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 2);

    h.insertCalls[1].release();
    const track = await retry;
    assert.equal(track.song.id, 'song-0');
    assert.equal(getPlaylistEntryState(run, 0), 'ready');
    assert.deepEqual(h.nativeQueue, ['song-0']);
  });
});

describe('playlist replacement', () => {
  test('replacement while resolution is in progress', async () => {
    const h = makeHarness();
    const runA = startPlaylistRun(
      'pl-a',
      1,
      [{ playlistIndex: 0, songId: 'song-a' }],
      h.deps,
    );
    markPlaylistRunJoinable(runA);

    const pending = ensurePlaylistEntryInserted(runA, 0);
    await tick();
    assert.equal(h.pollCalls.length, 1);
    assert.equal(h.downloadCalls.length, 1);
    assert.equal(h.downloadCalls[0].songId, 'song-a');
    const abortOfA = h.pollCalls[0].shouldAbort;
    assert.equal(abortOfA(), false);
    assert.equal(h.downloadCalls[0].shouldAbort(), false);

    const runB = startPlaylistRun(
      'pl-b',
      1,
      [{ playlistIndex: 0, songId: 'song-b' }],
      h.deps,
    );
    assert.equal(abortOfA(), true);
    assert.equal(h.downloadCalls[0].shouldAbort(), true);

    // The old poll resolving late must not insert into the new queue.
    h.releasePoll('job-a', 'song-a');
    await assert.rejects(pending, isCancelled);
    assert.equal(h.insertCalls.length, 0);
    assert.equal(h.notifications.count, 0);

    // The new run is untouched and starts clean.
    assert.equal(getPlaylistEntryState(runB, 0), 'pending');
    assert.equal(getPlaylistEntryState(runA, 0), null);
  });

  test('replacement while native insertion is in progress', async () => {
    const h = makeHarness();
    const runA = startPlaylistRun(
      'pl-a',
      1,
      [{ playlistIndex: 0, songId: 'song-a' }],
      h.deps,
    );
    markPlaylistRunJoinable(runA);

    const pending = ensurePlaylistEntryInserted(runA, 0);
    h.releasePoll('job-a', 'song-a');
    await tick();
    assert.equal(getPlaylistEntryState(runA, 0), 'inserting');
    assert.equal(h.insertCalls.length, 1);

    const runB = startPlaylistRun(
      'pl-b',
      1,
      [{ playlistIndex: 0, songId: 'song-b' }],
      h.deps,
    );

    // The held insertion completing late must not mark, enqueue, or notify.
    h.insertCalls[0].release();
    await assert.rejects(pending, isCancelled);
    assert.equal(runA.entries.get(0)?.state, 'inserting');
    assert.equal(h.notifications.count, 0);

    // The new run's state is untouched by the old completion.
    assert.equal(getPlaylistEntryState(runB, 0), 'pending');
    assert.equal(getPlaylistEntryState(runA, 0), null);
  });
});

describe('playlist order', () => {
  test('successful insertion preserves playlist order', async () => {
    const h = makeHarness();
    const run = startPlaylistRun(
      'pl',
      3,
      [
        { playlistIndex: 0, songId: 'song-0' },
        { playlistIndex: 2, songId: 'song-2' },
      ],
      h.deps,
      { songIds: ['song-0', 'song-1', 'song-2'] },
    );
    // Index 1 is a ready track already in the queue.
    h.nativeQueue.push('song-1');
    markPlaylistRunJoinable(run);

    // Resolve out of order: later entry first.
    const second = ensurePlaylistEntryInserted(run, 2);
    const first = ensurePlaylistEntryInserted(run, 0);
    h.releasePoll('job-2', 'song-2');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    assert.equal(h.insertCalls[0].position, 1);
    h.insertCalls[0].release();
    await second;

    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 2);
    assert.equal(h.insertCalls[1].position, 0);
    h.insertCalls[1].release();
    await first;

    assert.deepEqual(h.nativeQueue, ['song-0', 'song-1', 'song-2']);
    assert.equal(getPlaylistEntryState(run, 0), 'ready');
    assert.equal(getPlaylistEntryState(run, 2), 'ready');
  });
});

describe('run joinability', () => {
  test('runs publish for tap-joining only once settled', async () => {
    const h = makeHarness();
    const run = startPlaylistRun(
      'pl',
      1,
      [{ playlistIndex: 0, songId: 'song-0' }],
      h.deps,
    );
    assert.equal(isPlaylistRunJoinable(run), false);

    markPlaylistRunJoinable(run);
    assert.equal(isPlaylistRunJoinable(run), true);

    // A superseded run is never joinable and cannot be republished.
    startPlaylistRun('pl-next', 0, [], h.deps);
    assert.equal(isPlaylistRunJoinable(run), false);
    markPlaylistRunJoinable(run);
    assert.equal(isPlaylistRunJoinable(run), false);
  });
});

describe('sequential background resolution', () => {
  function startTriple(h: MockHarness): PlaylistRun<FakeSong, FakeTrack> {
    const run = startPlaylistRun(
      'pl',
      3,
      [
        { playlistIndex: 0, songId: 'song-0' },
        { playlistIndex: 1, songId: 'song-1' },
        { playlistIndex: 2, songId: 'song-2' },
      ],
      h.deps,
      { songIds: ['song-0', 'song-1', 'song-2'] },
    );
    markPlaylistRunJoinable(run);
    return run;
  }

  test('background entries resolve one at a time in playlist order', async () => {
    const h = makeHarness();
    const run = startTriple(h);

    resolvePlaylistEntriesInBackground(run);
    await tick();
    // Only the first entry polls; the rest wait without burning timeouts.
    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-0'],
    );
    assert.equal(getPlaylistEntryState(run, 1), 'pending');
    assert.equal(getPlaylistEntryState(run, 2), 'pending');

    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    h.insertCalls[0].release();
    await tick();
    assert.equal(getPlaylistEntryState(run, 0), 'ready');

    // Entry 1 starts only after entry 0 fully landed.
    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-0', 'job-1'],
    );
    h.releasePoll('job-1', 'song-1');
    await tick();
    h.insertCalls[1].release();
    await tick();

    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-0', 'job-1', 'job-2'],
    );
    h.releasePoll('job-2', 'song-2');
    await tick();
    h.insertCalls[2].release();
    await tick();

    assert.deepEqual(h.nativeQueue, ['song-0', 'song-1', 'song-2']);
    assert.equal(getPlaylistEntryState(run, 2), 'ready');
  });

  test('a tap starts immediately while the background queue keeps order', async () => {
    const h = makeHarness();
    const run = startTriple(h);

    resolvePlaylistEntriesInBackground(run);
    await tick();
    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-0'],
    );

    // Tap the last entry: its poll starts at once, ahead of the queue.
    const tap = ensurePlaylistEntryInserted(run, 2);
    await tick();
    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-0', 'job-2'],
    );

    // The tapped entry finishes first and inserts at the (still empty) head.
    h.releasePoll('job-2', 'song-2');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    assert.equal(h.insertCalls[0].position, 0);
    h.insertCalls[0].release();
    const tapped = await tap;
    assert.equal(tapped.song.id, 'song-2');

    // The background queue continues in order behind it.
    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 2);
    assert.equal(h.insertCalls[1].position, 0);
    h.insertCalls[1].release();
    await tick();

    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-0', 'job-2', 'job-1'],
    );
    h.releasePoll('job-1', 'song-1');
    await tick();
    assert.equal(h.insertCalls[2].position, 1);
    h.insertCalls[2].release();
    await tick();

    // Out-of-order completion still lands in playlist order.
    assert.deepEqual(h.nativeQueue, ['song-0', 'song-1', 'song-2']);
  });

  test('a failed entry does not starve the rest of the queue', async () => {
    const h = makeHarness();
    const run = startTriple(h);

    resolvePlaylistEntriesInBackground(run);
    await tick();
    h.failPoll('job-0', new Error('download failed'));
    await tick();
    assert.equal(getPlaylistEntryState(run, 0), 'failed');

    // The chain moves on despite the failure.
    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-0', 'job-1'],
    );
    h.releasePoll('job-1', 'song-1');
    await tick();
    h.insertCalls[0].release();
    await tick();
    assert.equal(getPlaylistEntryState(run, 1), 'ready');

    // And the failed entry still retries on demand.
    const retry = ensurePlaylistEntryInserted(run, 0);
    await tick();
    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-0', 'job-1', 'job-2', 'job-0'],
    );
    h.releasePoll('job-0', 'song-0');
    await tick();
    h.insertCalls[h.insertCalls.length - 1].release();
    await retry;
    assert.equal(getPlaylistEntryState(run, 0), 'ready');
  });

  test('playlist replacement stops the background queue', async () => {
    const h = makeHarness();
    const runA = startTriple(h);

    resolvePlaylistEntriesInBackground(runA);
    await tick();
    assert.equal(h.pollCalls.length, 1);
    assert.deepEqual(
      h.downloadCalls.map((call) => call.songId),
      ['song-0'],
    );

    startPlaylistRun('pl-next', 0, [], h.deps);
    // The superseded run aborts its download: the poll must stop instead of
    // landing a foreign stream.
    assert.equal(h.downloadCalls[0].shouldAbort(), true);
    h.releasePoll('job-0', 'song-0');
    await tick();
    await tick();

    // The old loop never reaches entry 1; nothing inserts or notifies.
    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-0'],
    );
    assert.equal(h.downloadCalls.length, 1);
    assert.equal(h.insertCalls.length, 0);
    assert.equal(h.notifications.count, 0);
  });
});

describe('download-start retry', () => {
  async function waitFor(predicate: () => boolean): Promise<void> {
    const deadline = Date.now() + 10000;
    while (!predicate()) {
      if (Date.now() > deadline) throw new Error('waitFor timed out');
      await new Promise<void>((resolve) => setTimeout(resolve, 25));
    }
  }

  test('transient start failures retry with backoff, entry never marked failed mid-retry', async () => {
    const h = makeHarness();
    const run = startPlaylistRun('pl', 1, [{ playlistIndex: 0, songId: 'song-0' }], h.deps);
    markPlaylistRunJoinable(run);
    h.setReady('song-0');
    h.failNextStarts('song-0', 2);

    const pipeline = ensurePlaylistEntryInserted(run, 0);
    await tick();
    await tick();
    // First start failed; the entry is still resolving through its backoff.
    assert.equal(getPlaylistEntryState(run, 0), 'resolving');
    assert.equal(h.downloadCalls.length, 1);

    await waitFor(() => h.insertCalls.length === 1);
    h.insertCalls[0].release();
    await pipeline;
    assert.equal(getPlaylistEntryState(run, 0), 'ready');
    assert.deepEqual(
      h.downloadCalls.map((call) => call.songId),
      ['song-0', 'song-0', 'song-0'],
    );
  });

  test('entry is marked failed only after start retries are exhausted', async () => {
    const h = makeHarness();
    const run = startPlaylistRun('pl', 1, [{ playlistIndex: 0, songId: 'song-0' }], h.deps);
    markPlaylistRunJoinable(run);
    h.failNextStarts('song-0', 10);

    await assert.rejects(ensurePlaylistEntryInserted(run, 0), /network down/);
    assert.equal(getPlaylistEntryState(run, 0), 'failed');
    // Bounded: initial attempt + 2 retries, never a fourth start.
    assert.equal(h.downloadCalls.length, 3);
  });

  test('run replacement during start backoff cancels the retry', async () => {
    const h = makeHarness();
    const run = startPlaylistRun('pl', 1, [{ playlistIndex: 0, songId: 'song-0' }], h.deps);
    markPlaylistRunJoinable(run);
    h.failNextStarts('song-0', 10);

    const pipeline = ensurePlaylistEntryInserted(run, 0);
    await tick();
    await tick();
    assert.equal(h.downloadCalls.length, 1);

    startPlaylistRun('pl-next', 0, [], h.deps);
    await assert.rejects(pipeline, isCancelled);
    // Past the first backoff interval: no second start ever fired.
    await new Promise<void>((resolve) => setTimeout(resolve, 1100));
    assert.equal(h.downloadCalls.length, 1);
    assert.equal(h.insertCalls.length, 0);
  });

  test('a late job response for a replaced run is never registered', async () => {
    const registerJobCalls: { jobId: string; songId: string }[] = [];
    let captured: {
      onJob: (jobId: string) => void;
      shouldAbort: () => boolean;
    } | null = null;
    let releaseDownload: (value: PlaylistPendingResolved<FakeSong>) => void = () => {};
    const deps: FakeDeps = {
      resolveDownload: (_songId, callbacks) => {
        captured = callbacks;
        return new Promise<PlaylistPendingResolved<FakeSong>>((resolve) => {
          releaseDownload = resolve;
        });
      },
      registerJob: (jobId, songId) => {
        registerJobCalls.push({ jobId, songId });
      },
      createTrack: async (song) => ({ mediaId: song.id, song }),
      addTrackToMap: () => {},
      getLiveQueueSnapshot: async () => ({ items: [], activeIndex: null }),
      insertNativeTrack: async () => {},
      notifyQueueUpdate: () => {},
    };
    const run = startPlaylistRun('pl', 1, [{ playlistIndex: 0, songId: 'song-0' }], deps);
    markPlaylistRunJoinable(run);

    const pipeline = ensurePlaylistEntryInserted(run, 0);
    await tick();
    const callbacks = captured as unknown as {
      onJob: (jobId: string) => void;
      shouldAbort: () => boolean;
    };
    assert.ok(callbacks);
    // The run is replaced while the POST is in flight; the job response
    // lands afterwards and must not write into the shared job registry.
    cancelPlaylistResolution();
    callbacks.onJob('job-0');
    assert.deepEqual(registerJobCalls, []);

    releaseDownload({ song: { id: 'song-0' }, playbackToken: 'token-song-0' });
    await assert.rejects(pipeline, isCancelled);
  });
});

describe('play order', () => {
  function startShuffled(h: MockHarness): PlaylistRun<FakeSong, FakeTrack> {
    const run = startPlaylistRun(
      'pl',
      3,
      [
        { playlistIndex: 0, songId: 'song-0' },
        { playlistIndex: 1, songId: 'song-1' },
        { playlistIndex: 2, songId: 'song-2' },
      ],
      h.deps,
      {
        songIds: ['song-0', 'song-1', 'song-2'],
        playOrder: [2, 0, 1],
      },
    );
    markPlaylistRunJoinable(run);
    return run;
  }

  function startLateStart(
    h: MockHarness,
    playOrder: readonly number[] = [0, 1, 2],
  ): PlaylistRun<FakeSong, FakeTrack> {
    const run = startPlaylistRun(
      'pl',
      3,
      [
        { playlistIndex: 0, songId: 'song-0' },
        { playlistIndex: 1, songId: 'song-1' },
      ],
      h.deps,
      { songIds: ['song-0', 'song-1', 'song-2'], playOrder },
    );
    // Started at song-2: it is live and playing, 0 and 1 pending.
    h.nativeQueue.push('song-2');
    h.activeIndex = 0;
    markPlaylistRunJoinable(run);
    return run;
  }

  function startFloorSearch(h: MockHarness): PlaylistRun<FakeSong, FakeTrack> {
    const run = startPlaylistRun(
      'pl',
      4,
      [
        { playlistIndex: 2, songId: 'song-c' },
        { playlistIndex: 3, songId: 'song-d' },
      ],
      h.deps,
      {
        songIds: ['song-a', 'song-b', 'song-c', 'song-d'],
        playOrder: [0, 2, 3, 1],
      },
    );
    // Play order [A, C, D, B]; live [A(playing), B, manual pick].
    h.nativeQueue.push('song-a', 'song-b', 'song-m::manual-1');
    h.markNativeManual(2);
    h.activeIndex = 0;
    markPlaylistRunJoinable(run);
    return run;
  }

  test('run options carry song ids and the initial play order', () => {
    const h = makeHarness();
    const run = startShuffled(h);
    assert.deepEqual(run.songIds, ['song-0', 'song-1', 'song-2']);
    assert.deepEqual(run.playOrder, [2, 0, 1]);
  });

  test('invalid options fall back to unknown songs and identity order', () => {
    const h = makeHarness();
    const run = startPlaylistRun('pl', 2, [], h.deps, {
      songIds: ['only-one'],
      playOrder: [0, 0],
    });
    assert.deepEqual(run.songIds, []);
    assert.deepEqual(run.playOrder, [0, 1]);
  });

  test('setPlaylistPlayOrder takes permutations and rejects the rest', () => {
    const h = makeHarness();
    const run = startPlaylistRun('pl', 2, [], h.deps);
    assert.deepEqual(run.playOrder, [0, 1]);
    assert.equal(setPlaylistPlayOrder(run, [1, 0]), true);
    assert.deepEqual(run.playOrder, [1, 0]);
    assert.equal(setPlaylistPlayOrder(run, [0, 0]), false);
    assert.equal(setPlaylistPlayOrder(run, [0]), false);
    assert.deepEqual(run.playOrder, [1, 0]);

    startPlaylistRun('pl-next', 0, [], h.deps);
    assert.equal(setPlaylistPlayOrder(run, [0, 1]), false);
    assert.deepEqual(run.playOrder, [1, 0]);
  });

  test('pending inserts follow play ranks, not playlist indices', async () => {
    const h = makeHarness();
    const run = startPlaylistRun(
      'pl',
      3,
      [
        { playlistIndex: 0, songId: 'song-0' },
        { playlistIndex: 1, songId: 'song-1' },
      ],
      h.deps,
      {
        songIds: ['song-0', 'song-1', 'song-2'],
        playOrder: [2, 0, 1],
      },
    );
    // Index 2 is a ready track already in the queue (rank 0).
    h.nativeQueue.push('song-2');
    markPlaylistRunJoinable(run);

    // Resolve out of rank order: entry 1 (rank 2) first.
    const second = ensurePlaylistEntryInserted(run, 1);
    const first = ensurePlaylistEntryInserted(run, 0);
    h.releasePoll('job-1', 'song-1');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    // Nothing live ranks after it (idx 2 is rank 0): at the end, position 1.
    assert.equal(h.insertCalls[0].position, 1);
    h.insertCalls[0].release();
    await second;

    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 2);
    // First live song ranked after it (rank 1): idx 1 at live 1.
    assert.equal(h.insertCalls[1].position, 1);
    h.insertCalls[1].release();
    await first;

    assert.deepEqual(h.nativeQueue, ['song-2', 'song-0', 'song-1']);
  });

  test('a removed song cannot shift the insert position', async () => {
    const h = makeHarness();
    const run = startPlaylistRun(
      'pl',
      4,
      [{ playlistIndex: 2, songId: 'song-2' }],
      h.deps,
      { songIds: ['song-0', 'song-1', 'song-2', 'song-3'] },
    );
    // Index 1 was removed from the queue; 0 and 3 are live, 0 playing.
    h.nativeQueue.push('song-0', 'song-3');
    h.activeIndex = 0;
    markPlaylistRunJoinable(run);

    const inserted = ensurePlaylistEntryInserted(run, 2);
    h.releasePoll('job-2', 'song-2');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    // Ranked after it: only idx 3 — before it, at position 1. The removed
    // idx 1 is simply not live.
    assert.equal(h.insertCalls[0].position, 1);
    h.insertCalls[0].release();
    await inserted;
    assert.deepEqual(h.nativeQueue, ['song-0', 'song-2', 'song-3']);
  });

  test('starting at a later song slots earlier pending tracks before it', async () => {
    const h = makeHarness();
    const run = startLateStart(h);

    const first = ensurePlaylistEntryInserted(run, 0);
    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    assert.equal(h.insertCalls[0].position, 0);
    h.insertCalls[0].release();
    await first;

    // The head insert shifted the live active index 0 -> 1.
    h.activeIndex = 1;
    const second = ensurePlaylistEntryInserted(run, 1);
    h.releasePoll('job-1', 'song-1');
    await tick();
    assert.equal(h.insertCalls.length, 2);
    assert.equal(h.insertCalls[1].position, 1);
    h.insertCalls[1].release();
    await second;

    assert.deepEqual(h.nativeQueue, ['song-0', 'song-1', 'song-2']);
  });

  test('starting at a later song resolves out of order into playlist order', async () => {
    const h = makeHarness();
    const run = startLateStart(h);

    const second = ensurePlaylistEntryInserted(run, 1);
    h.releasePoll('job-1', 'song-1');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    assert.equal(h.insertCalls[0].position, 0);
    h.insertCalls[0].release();
    await second;

    // The head insert shifted the live active index 0 -> 1.
    h.activeIndex = 1;
    const first = ensurePlaylistEntryInserted(run, 0);
    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 2);
    assert.equal(h.insertCalls[1].position, 0);
    h.insertCalls[1].release();
    await first;

    assert.deepEqual(h.nativeQueue, ['song-0', 'song-1', 'song-2']);
  });

  test('toggle off before earlier pending tracks resolve keeps playlist order', async () => {
    const h = makeHarness();
    const run = startLateStart(h, [2, 0, 1]);

    // Shuffle toggles off: identity again before anything lands.
    assert.equal(setPlaylistPlayOrder(run, [0, 1, 2]), true);

    const first = ensurePlaylistEntryInserted(run, 0);
    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    assert.equal(h.insertCalls[0].position, 0);
    h.insertCalls[0].release();
    await first;

    h.activeIndex = 1;
    const second = ensurePlaylistEntryInserted(run, 1);
    h.releasePoll('job-1', 'song-1');
    await tick();
    assert.equal(h.insertCalls.length, 2);
    assert.equal(h.insertCalls[1].position, 1);
    h.insertCalls[1].release();
    await second;

    assert.deepEqual(h.nativeQueue, ['song-0', 'song-1', 'song-2']);
  });

  test('toggle off before earlier pending tracks resolve, out of order', async () => {
    const h = makeHarness();
    const run = startLateStart(h, [2, 0, 1]);

    // Shuffle toggles off: identity again before anything lands.
    assert.equal(setPlaylistPlayOrder(run, [0, 1, 2]), true);

    const second = ensurePlaylistEntryInserted(run, 1);
    h.releasePoll('job-1', 'song-1');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    assert.equal(h.insertCalls[0].position, 0);
    h.insertCalls[0].release();
    await second;

    h.activeIndex = 1;
    const first = ensurePlaylistEntryInserted(run, 0);
    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 2);
    assert.equal(h.insertCalls[1].position, 0);
    h.insertCalls[1].release();
    await first;

    assert.deepEqual(h.nativeQueue, ['song-0', 'song-1', 'song-2']);
  });

  test('ranked-after inserts search from the floor, in order', async () => {
    const h = makeHarness();
    const run = startFloorSearch(h);

    const c = ensurePlaylistEntryInserted(run, 2);
    h.releasePoll('job-c', 'song-c');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    assert.equal(h.insertCalls[0].position, 3);
    h.insertCalls[0].release();
    await c;

    const d = ensurePlaylistEntryInserted(run, 3);
    h.releasePoll('job-d', 'song-d');
    await tick();
    assert.equal(h.insertCalls.length, 2);
    assert.equal(h.insertCalls[1].position, 4);
    h.insertCalls[1].release();
    await d;

    assert.deepEqual(h.nativeQueue, [
      'song-a',
      'song-b',
      'song-m::manual-1',
      'song-c',
      'song-d',
    ]);
  });

  test('ranked-after inserts search from the floor, out of order', async () => {
    const h = makeHarness();
    const run = startFloorSearch(h);

    const d = ensurePlaylistEntryInserted(run, 3);
    h.releasePoll('job-d', 'song-d');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    assert.equal(h.insertCalls[0].position, 3);
    h.insertCalls[0].release();
    await d;

    const c = ensurePlaylistEntryInserted(run, 2);
    h.releasePoll('job-c', 'song-c');
    await tick();
    assert.equal(h.insertCalls.length, 2);
    assert.equal(h.insertCalls[1].position, 3);
    h.insertCalls[1].release();
    await c;

    assert.deepEqual(h.nativeQueue, [
      'song-a',
      'song-b',
      'song-m::manual-1',
      'song-c',
      'song-d',
    ]);
  });

  test('an insert never lands ahead of a queued Play Next song', async () => {
    const h = makeHarness();
    const run = startPlaylistRun(
      'pl',
      3,
      [{ playlistIndex: 1, songId: 'song-1' }],
      h.deps,
      {
        songIds: ['song-0', 'song-1', 'song-2'],
        playOrder: [0, 1, 2],
      },
    );
    // Live [song-0(playing), manual pick, song-2]: entry 1 ranks between
    // 0 and 2, but the manual pick holds its place.
    h.nativeQueue.push('song-0', 'song-9::manual-1', 'song-2');
    h.markNativeManual(1);
    h.activeIndex = 0;
    markPlaylistRunJoinable(run);

    const inserted = ensurePlaylistEntryInserted(run, 1);
    h.releasePoll('job-1', 'song-1');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    assert.equal(h.insertCalls[0].position, 2);
    h.insertCalls[0].release();
    await inserted;
    assert.deepEqual(h.nativeQueue, [
      'song-0',
      'song-9::manual-1',
      'song-1',
      'song-2',
    ]);
  });

  test('background entries resolve one at a time in play-rank order', async () => {
    const h = makeHarness();
    const run = startShuffled(h);

    resolvePlaylistEntriesInBackground(run);
    await tick();
    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-2'],
    );

    h.releasePoll('job-2', 'song-2');
    await tick();
    assert.equal(h.insertCalls[0].position, 0);
    h.insertCalls[0].release();
    await tick();
    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-2', 'job-0'],
    );

    h.releasePoll('job-0', 'song-0');
    await tick();
    h.insertCalls[1].release();
    await tick();
    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-2', 'job-0', 'job-1'],
    );

    h.releasePoll('job-1', 'song-1');
    await tick();
    h.insertCalls[2].release();
    await tick();
    assert.deepEqual(h.nativeQueue, ['song-2', 'song-0', 'song-1']);
  });

  test('background picks follow the current order, not the start order', async () => {
    const h = makeHarness();
    const run = startPlaylistRun(
      'pl',
      3,
      [
        { playlistIndex: 0, songId: 'song-0' },
        { playlistIndex: 1, songId: 'song-1' },
        { playlistIndex: 2, songId: 'song-2' },
      ],
      h.deps,
      { songIds: ['song-0', 'song-1', 'song-2'] },
    );
    markPlaylistRunJoinable(run);

    resolvePlaylistEntriesInBackground(run);
    await tick();
    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-0'],
    );

    // A toggle lands mid-download: the in-flight entry keeps polling, but
    // the rest of the queue redirects to the new order [2, 1, 0].
    setPlaylistPlayOrder(run, [2, 1, 0]);
    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    h.insertCalls[0].release();
    await tick();
    assert.equal(getPlaylistEntryState(run, 0), 'ready');

    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-0', 'job-2'],
    );
    h.releasePoll('job-2', 'song-2');
    await tick();
    h.insertCalls[1].release();
    await tick();
    assert.deepEqual(
      h.pollCalls.map((call) => call.jobId),
      ['job-0', 'job-2', 'job-1'],
    );
  });
});

describe('insert-chain exclusion', () => {
  test('a reorder waits for a held insert without cancelling it', async () => {
    const h = makeHarness();
    const run = startPlaylistRun(
      'pl',
      1,
      [{ playlistIndex: 0, songId: 'song-0' }],
      h.deps,
    );
    markPlaylistRunJoinable(run);

    const events: string[] = [];
    const inserted = ensurePlaylistEntryInserted(run, 0);
    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 1);

    // The insert call is held: the reorder must wait behind it.
    const excluded = withPlaylistInsertChain(run, async () => {
      events.push('reorder');
    });
    await tick();
    assert.deepEqual(events, []);

    h.insertCalls[0].release();
    await inserted;
    assert.equal(await excluded, true);
    assert.deepEqual(events, ['reorder']);
    // One poll, one insert: the download was neither cancelled nor restarted.
    assert.equal(h.pollCalls.length, 1);
    assert.equal(h.insertCalls.length, 1);
    assert.equal(getPlaylistEntryState(run, 0), 'ready');
  });

  test('exclusion on a stale run resolves false without running', async () => {
    const h = makeHarness();
    const run = startPlaylistRun(
      'pl',
      1,
      [{ playlistIndex: 0, songId: 'song-0' }],
      h.deps,
    );
    startPlaylistRun('pl-next', 0, [], h.deps);

    let ran = false;
    const applied = await withPlaylistInsertChain(run, async () => {
      ran = true;
    });
    assert.equal(applied, false);
    assert.equal(ran, false);
  });

  test('a throwing reorder still releases the chain', async () => {
    const h = makeHarness();
    const run = startPlaylistRun(
      'pl',
      1,
      [{ playlistIndex: 0, songId: 'song-0' }],
      h.deps,
    );
    markPlaylistRunJoinable(run);

    await assert.rejects(
      withPlaylistInsertChain(run, async () => {
        throw new Error('reorder boom');
      }),
      /reorder boom/,
    );

    const inserted = ensurePlaylistEntryInserted(run, 0);
    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    h.insertCalls[0].release();
    await inserted;
    assert.equal(getPlaylistEntryState(run, 0), 'ready');
  });
});

describe('resolve-ahead window', () => {
  const TOTAL = 20;

  function downloadSongIds(h: MockHarness): string[] {
    return h.downloadCalls.map((call) => call.songId);
  }

  function startTwenty(h: MockHarness): PlaylistRun<FakeSong, FakeTrack> {
    const songIds = Array.from({ length: TOTAL }, (_, i) => `song-${i}`);
    const run = startPlaylistRun(
      'pl',
      TOTAL,
      songIds.map((songId, playlistIndex) => ({ playlistIndex, songId })),
      h.deps,
      { songIds },
    );
    markPlaylistRunJoinable(run);
    return run;
  }

  /**
   * Settle one download's poll + insert. The loop is serial, so the last
   * insert call is always the settled download's own.
   */
  async function settleDownload(h: MockHarness, index: number): Promise<void> {
    h.releasePoll(`job-${index}`, `song-${index}`);
    await tick();
    h.insertCalls[h.insertCalls.length - 1].release();
    await tick();
  }

  test('a 20-pending playlist starts exactly 5 resolutions, never more', async () => {
    assert.equal(PLAYLIST_RESOLVE_WINDOW, 5);
    const h = makeHarness();
    const run = startTwenty(h);

    resolvePlaylistEntriesInBackground(run);
    await tick();
    assert.deepEqual(downloadSongIds(h), ['song-0']);

    // Settle four: each landing slides the window by one.
    for (const index of [0, 1, 2, 3]) {
      await settleDownload(h, index);
    }
    // Four landed + the fifth in flight: the window is full.
    assert.deepEqual(downloadSongIds(h), [
      'song-0',
      'song-1',
      'song-2',
      'song-3',
      'song-4',
    ]);
    await tick();
    await tick();
    // Still five: strictly one at a time — the sixth download starts only
    // after the fifth settles, and then only inside the window.
    assert.equal(h.downloadCalls.length, 5);
    // Even fully settled, nothing beyond the window downloads while nothing
    // plays: five ready-and-live rows hold every slot, so the loop exits.
    await settleDownload(h, 4);
    resolvePlaylistEntriesInBackground(run);
    await tick();
    assert.equal(h.downloadCalls.length, 5);
    assert.equal(h.pollCalls.length, 5);
    for (let i = 5; i < TOTAL; i++) {
      assert.equal(getPlaylistEntryState(run, i), 'pending');
    }
  });

  test('the window advances when the active track changes', async () => {
    const h = makeHarness();
    const run = startTwenty(h);

    resolvePlaylistEntriesInBackground(run);
    await tick();
    for (const index of [0, 1, 2, 3]) {
      await settleDownload(h, index);
    }
    assert.equal(h.downloadCalls.length, 5);

    // Playback reaches the last landed song: the transition trigger re-kicks.
    // The in-flight head download is never cancelled for this — the loop
    // re-plans from the fresh snapshot once it settles.
    h.activeIndex = 3;
    resolvePlaylistEntriesInBackground(run);
    await tick();
    assert.equal(h.downloadCalls.length, 5);
    await settleDownload(h, 4);
    assert.deepEqual(downloadSongIds(h), [
      'song-0',
      'song-1',
      'song-2',
      'song-3',
      'song-4',
      'song-5',
    ]);
    // song-5 is the window head now; the far tail still waits.
    assert.equal(getPlaylistEntryState(run, 5), 'resolving');
    for (let i = 6; i < TOTAL; i++) {
      assert.equal(getPlaylistEntryState(run, i), 'pending');
    }
  });

  test('a tap on an out-of-window entry resolves immediately', async () => {
    const h = makeHarness();
    const run = startTwenty(h);

    resolvePlaylistEntriesInBackground(run);
    await tick();
    assert.deepEqual(downloadSongIds(h), ['song-0']);

    // Tap far beyond the window while the head download is still in flight.
    const tap = ensurePlaylistEntryInserted(run, 15);
    await tick();
    assert.deepEqual(downloadSongIds(h), ['song-0', 'song-15']);
    assert.equal(getPlaylistEntryState(run, 15), 'resolving');

    // Both land, each at its play-order position.
    h.releasePoll('job-0', 'song-0');
    await tick();
    assert.equal(h.insertCalls.length, 1);
    assert.equal(h.insertCalls[0].position, 0);
    h.insertCalls[0].release();
    h.releasePoll('job-15', 'song-15');
    await tick();
    assert.equal(h.insertCalls.length, 2);
    assert.equal(h.insertCalls[1].position, 1);
    h.insertCalls[1].release();
    const track = await tap;
    assert.equal(track.song.id, 'song-15');
    await tick();
    assert.deepEqual(h.nativeQueue, ['song-0', 'song-15']);
    assert.equal(getPlaylistEntryState(run, 15), 'ready');

    // The loop kept its order behind the tap: song-1 is next.
    assert.ok(downloadSongIds(h).includes('song-1'));
  });

  test("'ready' responses skip polling", async () => {
    const h = makeHarness();
    h.setReady('song-0');
    h.setReady('song-1');
    const run = startPlaylistRun(
      'pl',
      2,
      [
        { playlistIndex: 0, songId: 'song-0' },
        { playlistIndex: 1, songId: 'song-1' },
      ],
      h.deps,
      { songIds: ['song-0', 'song-1'] },
    );
    markPlaylistRunJoinable(run);

    let jobCallbackFired = false;
    const tap = ensurePlaylistEntryInserted(run, 0, {
      onJob: () => {
        jobCallbackFired = true;
      },
    });
    await tick();
    // Downloaded, never polled, never registered.
    assert.deepEqual(downloadSongIds(h), ['song-0']);
    assert.equal(h.pollCalls.length, 0);
    assert.equal(h.registerJobCalls.length, 0);
    assert.equal(jobCallbackFired, false);
    assert.equal(h.insertCalls.length, 1);

    h.insertCalls[0].release();
    const track = await tap;
    assert.equal(track.song.id, 'song-0');
    assert.equal(getPlaylistEntryState(run, 0), 'ready');
    assert.deepEqual(h.nativeQueue, ['song-0']);

    // The landing re-kicked the loop, which treats ready the same way.
    await tick();
    assert.deepEqual(downloadSongIds(h), ['song-0', 'song-1']);
    assert.equal(h.pollCalls.length, 0);
    assert.equal(h.registerJobCalls.length, 0);
    assert.equal(h.insertCalls.length, 2);
    h.insertCalls[1].release();
    await tick();
    assert.equal(getPlaylistEntryState(run, 1), 'ready');
  });

  test('shuffle redirects the window', async () => {
    const h = makeHarness();
    const total = 8;
    const songIds = Array.from({ length: total }, (_, i) => `song-${i}`);
    const run = startPlaylistRun(
      'pl',
      total,
      songIds.map((songId, playlistIndex) => ({ playlistIndex, songId })),
      h.deps,
      { songIds },
    );
    markPlaylistRunJoinable(run);

    resolvePlaylistEntriesInBackground(run);
    await tick();
    assert.deepEqual(downloadSongIds(h), ['song-0']);

    // A toggle lands mid-download: the in-flight entry keeps downloading,
    // but the rest of the window redirects to the new order [7..0].
    setPlaylistPlayOrder(run, [7, 6, 5, 4, 3, 2, 1, 0]);
    await settleDownload(h, 0);
    assert.deepEqual(downloadSongIds(h), ['song-0', 'song-7']);
    // song-1..song-6 wait: the window follows the shuffled order now.
    for (let i = 1; i <= 6; i++) {
      assert.equal(getPlaylistEntryState(run, i), 'pending');
    }
  });
});
