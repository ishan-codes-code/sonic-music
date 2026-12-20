// --------------------------------------------------------------------------
// Tests for the pure stream-URL + playlist-pending predicates the player
// runs (playability, pending detection, RNTP header shape, queue positions,
// song-tap targets, stale-tail collection, manual media ids).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/playback/utils/streamHelpers.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPlaybackHeaders,
  collectStaleTailMediaIds,
  countEnqueuedBefore,
  formatManualMediaId,
  freshTapTarget,
  hasUsableStreamUrl,
  isPendingPlaylistTrack,
  nearestReadyIndex,
  normalizeJobId,
  partitionPlaylistTracks,
  queuedMediaIdsIncludeSong,
  songIdFromMediaId,
} from './streamHelpers';

describe('hasUsableStreamUrl', () => {
  test('accepts only non-blank string URLs', () => {
    assert.equal(hasUsableStreamUrl('https://cdn.example/stream/abc'), true);
    assert.equal(hasUsableStreamUrl('http://192.168.1.10:3000/stream/abc'), true);
    assert.equal(hasUsableStreamUrl(''), false);
    assert.equal(hasUsableStreamUrl('   '), false);
    assert.equal(hasUsableStreamUrl(null), false);
    assert.equal(hasUsableStreamUrl(undefined), false);
    assert.equal(hasUsableStreamUrl(42), false);
    assert.equal(hasUsableStreamUrl({}), false);
  });
});

describe('normalizeJobId', () => {
  test('trims usable ids and nulls the rest', () => {
    assert.equal(normalizeJobId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(normalizeJobId('  dQw4w9WgXcQ  '), 'dQw4w9WgXcQ');
    assert.equal(normalizeJobId(''), null);
    assert.equal(normalizeJobId('   '), null);
    assert.equal(normalizeJobId(null), null);
    assert.equal(normalizeJobId(undefined), null);
    assert.equal(normalizeJobId(42), null);
  });
});

describe('isPendingPlaylistTrack', () => {
  test('detects the missing-file shape: empty URL plus jobId', () => {
    assert.equal(
      isPendingPlaylistTrack({ streamUrl: '', jobId: 'dQw4w9WgXcQ' }),
      true,
    );
    assert.equal(
      isPendingPlaylistTrack({ streamUrl: '   ', jobId: 'dQw4w9WgXcQ' }),
      true,
    );
  });

  test('ready and unplayable tracks both read false', () => {
    // Ready: a URL means playable, even with a (stale) jobId attached.
    assert.equal(
      isPendingPlaylistTrack({
        streamUrl: 'https://cdn.example/stream/abc',
        jobId: 'dQw4w9WgXcQ',
      }),
      false,
    );
    assert.equal(
      isPendingPlaylistTrack({
        streamUrl: 'https://cdn.example/stream/abc',
      }),
      false,
    );
    // Unplayable: no URL and no pending marker to start a download from.
    assert.equal(
      isPendingPlaylistTrack({ streamUrl: '', jobId: '' }),
      false,
    );
    assert.equal(isPendingPlaylistTrack({ streamUrl: '' }), false);
    assert.equal(isPendingPlaylistTrack({}), false);
  });
});

describe('partitionPlaylistTracks', () => {
  const ready = (id: string) => ({
    id,
    streamUrl: `https://cdn.example/stream/${id}`,
  });
  const pending = (id: string) => ({ id, streamUrl: '', jobId: id });
  const broken = (id: string) => ({ id, streamUrl: '' });

  test('splits every track into exactly one group, order kept', () => {
    const tracks = [
      ready('a'),
      pending('b'),
      ready('c'),
      broken('d'),
      pending('e'),
    ];

    const partition = partitionPlaylistTracks(tracks);

    assert.deepEqual(
      partition.ready.map((entry) => entry.track.id),
      ['a', 'c'],
    );
    assert.deepEqual(
      partition.ready.map((entry) => entry.index),
      [0, 2],
    );
    assert.deepEqual(
      partition.pending.map((entry) => entry.track.id),
      ['b', 'e'],
    );
    assert.deepEqual(
      partition.pending.map((entry) => entry.index),
      [1, 4],
    );
    assert.deepEqual(
      partition.unplayable.map((entry) => entry.track.id),
      ['d'],
    );
    assert.deepEqual(
      partition.unplayable.map((entry) => entry.index),
      [3],
    );
  });

  test('an all-ready R2 playlist has no pending or unplayable tracks', () => {
    const partition = partitionPlaylistTracks([
      ready('a'),
      ready('b'),
      ready('c'),
    ]);

    assert.equal(partition.ready.length, 3);
    assert.deepEqual(partition.pending, []);
    assert.deepEqual(partition.unplayable, []);
  });
});

describe('buildPlaybackHeaders', () => {
  test('sends the playback token as a Bearer token, verbatim', () => {
    assert.deepEqual(buildPlaybackHeaders('playback-token-abc.123'), {
      Authorization: 'Bearer playback-token-abc.123',
    });
    // No trimming, no prefixing, no query params: the exact token goes out.
    assert.deepEqual(buildPlaybackHeaders('  spaced  '), {
      Authorization: 'Bearer   spaced  ',
    });
  });
});

describe('countEnqueuedBefore', () => {
  test('counts playlist-order insert positions', () => {
    // Playlist [R, P, R, P, R], all ready enqueued: pendings slot home.
    assert.equal(
      countEnqueuedBefore([true, false, true, false, true], 1),
      1,
    );
    assert.equal(
      countEnqueuedBefore([true, false, true, false, true], 3),
      2,
    );
    assert.equal(
      countEnqueuedBefore([true, true, true, false, true], 3),
      3,
    );
    assert.equal(countEnqueuedBefore([false, false], 0), 0);
    assert.equal(countEnqueuedBefore([], 0), 0);
  });

  test('clamps out-of-range indices instead of throwing', () => {
    assert.equal(countEnqueuedBefore([true, true], 99), 2);
    assert.equal(countEnqueuedBefore([true, true], -1), 0);
  });
});

describe('nearestReadyIndex', () => {
  test('prefers later tracks, then earlier ones', () => {
    assert.equal(nearestReadyIndex([true, false, true], 1), 2);
    assert.equal(nearestReadyIndex([true, false, false], 1), 0);
    assert.equal(nearestReadyIndex([false, false, true], 0), 2);
    assert.equal(nearestReadyIndex([true, false, true], 0), 0);
  });

  test('reports -1 when nothing is playable', () => {
    assert.equal(nearestReadyIndex([false, false], 0), -1);
    assert.equal(nearestReadyIndex([], 0), -1);
  });
});

describe('freshTapTarget', () => {
  const item = (mediaId?: string | null) => ({ mediaId });

  test('inserts after the active item so Previous returns to it', () => {
    assert.deepEqual(
      freshTapTarget([item('a'), item('b'), item('c')], 0, 'tapped'),
      { action: 'insert', index: 1 },
    );
    assert.deepEqual(
      freshTapTarget([item('a'), item('b'), item('c')], 1, 'tapped'),
      { action: 'insert', index: 2 },
    );
  });

  test('appends when the active item is last or unknown', () => {
    assert.deepEqual(
      freshTapTarget([item('a'), item('b')], 1, 'tapped'),
      { action: 'append' },
    );
    assert.deepEqual(
      freshTapTarget([item('a'), item('b')], null, 'tapped'),
      { action: 'append' },
    );
    assert.deepEqual(
      freshTapTarget([item('a'), item('b')], undefined, 'tapped'),
      { action: 'append' },
    );
  });

  test('sets the whole queue when empty', () => {
    assert.deepEqual(freshTapTarget([], 0, 'tapped'), { action: 'set' });
    assert.deepEqual(freshTapTarget([], null, 'tapped'), { action: 'set' });
  });

  test('resumes without touching the queue when tapping the active song', () => {
    assert.deepEqual(
      freshTapTarget([item('a'), item('tapped'), item('c')], 1, 'tapped'),
      { action: 'resume' },
    );
    // The same song elsewhere in the queue still inserts after active.
    assert.deepEqual(
      freshTapTarget([item('tapped'), item('b'), item('c')], 1, 'tapped'),
      { action: 'insert', index: 2 },
    );
  });

  test('resumes when the active copy is a manual pick of the tapped song', () => {
    // Without the song-id comparison the tap would insert a duplicate and
    // restart the song instead of resuming it.
    assert.deepEqual(
      freshTapTarget([item('a'), item('tapped::manual-1')], 1, 'tapped'),
      { action: 'resume' },
    );
    // A manual copy that is not active still inserts after active.
    assert.deepEqual(
      freshTapTarget(
        [item('tapped::manual-1'), item('b'), item('c')],
        1,
        'tapped',
      ),
      { action: 'insert', index: 2 },
    );
  });
});

describe('manual media ids', () => {
  test('format mints unique ids and parse strips back to the song id', () => {
    assert.equal(formatManualMediaId('song-1', 1), 'song-1::manual-1');
    assert.equal(formatManualMediaId('song-1', 2), 'song-1::manual-2');
    assert.equal(songIdFromMediaId('song-1::manual-1'), 'song-1');
    assert.equal(songIdFromMediaId('song-1::manual-12'), 'song-1');
  });

  test('plain media ids pass through; missing ids read null', () => {
    assert.equal(songIdFromMediaId('song-1'), 'song-1');
    assert.equal(songIdFromMediaId(null), null);
    assert.equal(songIdFromMediaId(undefined), null);
  });
});

describe('queuedMediaIdsIncludeSong', () => {
  test('matches direct queued songs', () => {
    assert.equal(
      queuedMediaIdsIncludeSong(new Set(['a', 'b']), 'b'),
      true,
    );
    assert.equal(queuedMediaIdsIncludeSong(new Set(['a', 'b']), 'c'), false);
    assert.equal(queuedMediaIdsIncludeSong(new Set([]), 'a'), false);
  });

  test('matches manual picks by their song id so radio skips them', () => {
    // A Play Next / Add to Queue copy already covers the song: without the
    // song-id comparison radio would commit a duplicate.
    assert.equal(
      queuedMediaIdsIncludeSong(new Set(['a', 'b::manual-3']), 'b'),
      true,
    );
    assert.equal(
      queuedMediaIdsIncludeSong(new Set(['a::manual-1']), 'b'),
      false,
    );
  });
});

describe('collectStaleTailMediaIds', () => {
  const item = (mediaId?: string | null) => ({ mediaId });
  const manual = (ids: string[]) => (mediaId: string | undefined) =>
    mediaId !== undefined && ids.includes(mediaId);

  test('collects every non-manual item after the active song', () => {
    assert.deepEqual(
      collectStaleTailMediaIds(
        [item('a'), item('b'), item('c'), item('d')],
        0,
        manual([]),
      ),
      ['b', 'c', 'd'],
    );
  });

  test('skips the contiguous manual block and keeps later manual picks', () => {
    assert.deepEqual(
      collectStaleTailMediaIds(
        [item('a'), item('m1'), item('m2'), item('r1'), item('m3'), item('r2')],
        0,
        manual(['m1', 'm2', 'm3']),
      ),
      ['r1', 'r2'],
    );
  });

  test('never collects the active item, earlier items, or missing mediaIds', () => {
    assert.deepEqual(
      collectStaleTailMediaIds(
        [item('a'), item(), item('c'), item(null)],
        1,
        manual([]),
      ),
      ['c'],
    );
    assert.deepEqual(collectStaleTailMediaIds([item('a')], 0, manual([])), []);
    assert.deepEqual(collectStaleTailMediaIds([], 0, manual([])), []);
  });

  test('collects from the head when nothing is active', () => {
    assert.deepEqual(
      collectStaleTailMediaIds([item('a'), item('b')], null, manual([])),
      ['a', 'b'],
    );
    assert.deepEqual(
      collectStaleTailMediaIds([item('m'), item('b')], null, manual(['m'])),
      ['b'],
    );
  });

  test('includes upcoming duplicates of the active song', () => {
    // The caller removes these from the native queue while keeping the
    // active item and its track-map entry.
    assert.deepEqual(
      collectStaleTailMediaIds(
        [item('a'), item('tapped'), item('r'), item('tapped')],
        1,
        manual([]),
      ),
      ['r', 'tapped'],
    );
  });
});
