// --------------------------------------------------------------------------
// Tests for the pure list-queue helpers the player runs (row → `/song/play`
// payload, list-tap planning).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/playback/utils/listQueue.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildListTrackPayload,
  classifyHandoffCurrent,
  countRemainingListSongs,
  handoffExcludedTrackKeys,
  handoffRepeatBlocksFlip,
  handoffSeedSongId,
  LIST_RESOLVE_WINDOW,
  planListResolveWindow,
  planListTap,
  RADIO_HANDOFF_ARM_REMAINING,
  shouldArmRadioHandoff,
  shouldFlipToRadio,
  type ListQueueTrack,
  type ListTapEntryStatus,
} from './listQueue';

function makeTrack(overrides: Partial<ListQueueTrack> = {}): ListQueueTrack {
  return {
    title: 'Title',
    artist: 'Artist',
    duration: '187',
    ...overrides,
  };
}

describe('buildListTrackPayload', () => {
  test('server rows resolve by songId only', () => {
    assert.deepEqual(
      buildListTrackPayload(
        makeTrack({ songId: 's1', youtubeId: 'y1', trackKey: 'k1' }),
      ),
      { songId: 's1' },
    );
  });

  test('youtubeId wins over trackKey and externalId', () => {
    const payload = buildListTrackPayload(
      makeTrack({ youtubeId: 'y1', trackKey: 'k1', externalId: 'e1' }),
    );
    assert.deepEqual(payload, {
      trackName: 'Title',
      artistName: 'Artist',
      image: undefined,
      duration: 187,
      albumName: undefined,
      youtubeId: 'y1',
    });
  });

  test('trackKey is used when youtubeId is missing, never as externalId', () => {
    const payload = buildListTrackPayload(
      makeTrack({ trackKey: 'k1', externalId: 'e1' }),
    ) as Record<string, unknown>;
    assert.equal(payload['trackKey'], 'k1');
    assert.ok(!('externalId' in payload));
    assert.ok(!('youtubeId' in payload));
  });

  test('remote rows fall back to externalId', () => {
    const payload = buildListTrackPayload(
      makeTrack({ externalId: 'e1' }),
    ) as Record<string, unknown>;
    assert.equal(payload['externalId'], 'e1');
  });

  test('mix rows never resolve as externalId', () => {
    assert.equal(
      buildListTrackPayload(makeTrack({ externalId: 'e1' }), {
        allowExternalId: false,
      }),
      null,
    );
    // …but keep their own identities.
    assert.deepEqual(
      buildListTrackPayload(makeTrack({ trackKey: 'k1' }), {
        allowExternalId: false,
      }),
      {
        trackName: 'Title',
        artistName: 'Artist',
        image: undefined,
        duration: 187,
        albumName: undefined,
        trackKey: 'k1',
      },
    );
  });

  test('rows without any identity are unplayable', () => {
    assert.equal(buildListTrackPayload(makeTrack()), null);
  });

  test('blank and junk durations are dropped, never NaN', () => {
    for (const duration of ['', '  ', 'abc']) {
      const payload = buildListTrackPayload(
        makeTrack({ duration, youtubeId: 'y1' }),
      ) as Record<string, unknown>;
      assert.equal(payload['duration'], undefined);
    }
    const payload = buildListTrackPayload(
      makeTrack({ duration: '0', youtubeId: 'y1' }),
    ) as Record<string, unknown>;
    assert.equal(payload['duration'], undefined);
  });

  test('artwork and album ride along when present', () => {
    const payload = buildListTrackPayload(
      makeTrack({ youtubeId: 'y1', artwork: 'art', album: 'alb' }),
    ) as Record<string, unknown>;
    assert.equal(payload['image'], 'art');
    assert.equal(payload['albumName'], 'alb');
  });
});

describe('planListTap', () => {
  const live = ['s0', 's1', 's2'];

  test('no covering run rebuilds from the tap', () => {
    assert.deepEqual(
      planListTap({
        runCovers: false,
        resolvable: true,
        entryStatus: 'ready',
        listIndex: 1,
        liveSongIds: live,
        songId: 's1',
      }),
      { action: 'rebuild' },
    );
  });

  test('unresolvable rows are unplayable', () => {
    assert.deepEqual(
      planListTap({
        runCovers: true,
        resolvable: false,
        entryStatus: null,
        listIndex: 3,
        liveSongIds: live,
        songId: null,
      }),
      { action: 'unplayable' },
    );
  });

  test('ready + live skips by identity', () => {
    assert.deepEqual(
      planListTap({
        runCovers: true,
        resolvable: true,
        entryStatus: 'ready',
        listIndex: 1,
        liveSongIds: live,
        songId: 's1',
      }),
      { action: 'skip-live', songId: 's1' },
    );
  });

  test('ready but removed from the queue rebuilds', () => {
    assert.deepEqual(
      planListTap({
        runCovers: true,
        resolvable: true,
        entryStatus: 'ready',
        listIndex: 1,
        liveSongIds: ['s0', 's2'],
        songId: 's1',
      }),
      { action: 'rebuild' },
    );
  });

  test('waiting, resolving, inserting, and failed resolve then skip', () => {
    for (const entryStatus of [
      'waiting',
      'resolving',
      'inserting',
      'failed',
    ] as const) {
      assert.deepEqual(
        planListTap({
          runCovers: true,
          resolvable: true,
          entryStatus,
          listIndex: 2,
          liveSongIds: live,
          songId: null,
        }),
        { action: 'resolve-then-skip', listIndex: 2 },
      );
    }
  });

  test('a resolvable row with no entry rebuilds defensively', () => {
    assert.deepEqual(
      planListTap({
        runCovers: true,
        resolvable: true,
        entryStatus: null,
        listIndex: 2,
        liveSongIds: live,
        songId: null,
      }),
      { action: 'rebuild' },
    );
  });
});

describe('radio handoff thresholds', () => {
  test('arms at the threshold, flips at zero', () => {
    assert.equal(RADIO_HANDOFF_ARM_REMAINING, 2);
    assert.equal(shouldArmRadioHandoff(3), false);
    assert.equal(shouldArmRadioHandoff(2), true);
    assert.equal(shouldArmRadioHandoff(0), true);
    assert.equal(shouldFlipToRadio(1), false);
    assert.equal(shouldFlipToRadio(0), true);
  });
});

describe('countRemainingListSongs', () => {
  const ids = ['s0', 's1', 's2', 's3'];
  const noManuals = [false, false, false, false];
  const identity = [0, 1, 2, 3];

  function count(overrides: {
    liveSongIds?: readonly (string | null)[];
    manualFlags?: readonly boolean[];
    activeIndex?: number | null;
    listSongIds?: readonly string[];
    playOrder?: readonly number[];
    unresolvedIndices?: readonly number[];
  }): number {
    return countRemainingListSongs({
      liveSongIds: ids,
      manualFlags: noManuals,
      activeIndex: 1,
      listSongIds: ids,
      playOrder: identity,
      unresolvedIndices: [],
      ...overrides,
    });
  }

  test('counts live upcoming list songs after the active item', () => {
    assert.equal(count({}), 2);
    assert.equal(count({ activeIndex: 3 }), 0);
    assert.equal(count({ activeIndex: null }), 4);
  });

  test('manual picks and unmapped songs are not list songs', () => {
    assert.equal(
      count({ manualFlags: [false, false, true, false] }),
      1,
    );
    assert.equal(
      count({ liveSongIds: ['s0', 's1', 'radio-x', 's3'] }),
      1,
    );
  });

  test('after-ranked unresolved entries count, before-ranked do not', () => {
    // Active s1 (rank 1): unresolved s3 (rank 3) will play, s0 (rank 0)
    // inserts behind the current song and never auto-plays.
    assert.equal(count({ unresolvedIndices: [3] }), 3);
    assert.equal(count({ unresolvedIndices: [0] }), 2);
    assert.equal(count({ unresolvedIndices: [0, 3] }), 3);
  });

  test('shuffled ranks drive the unresolved comparison, not positions', () => {
    // Play order [1, 3, 0, 2]: active s1 is rank 0, so every unresolved
    // entry counts.
    assert.equal(
      count({ playOrder: [1, 3, 0, 2], unresolvedIndices: [0, 2] }),
      4,
    );
  });

  test('a manual current anchors on the last list song before it', () => {
    assert.equal(
      count({
        liveSongIds: ['s0', 'm1', 's2', 's3'],
        manualFlags: [false, true, false, false],
        activeIndex: 1,
        unresolvedIndices: [0],
      }),
      2,
    );
  });

  test('an unmapped current with no anchor counts every unresolved entry', () => {
    assert.equal(
      count({
        liveSongIds: ['radio-x', 's1', 's2', 's3'],
        activeIndex: 0,
        unresolvedIndices: [0],
      }),
      4,
    );
  });
});

describe('handoffSeedSongId', () => {
  test('seeds from the last song in play order', () => {
    assert.equal(
      handoffSeedSongId(['s0', 's1', 's2'], [2, 0, 1]),
      's1',
    );
  });

  test('walks back past unresolved slots', () => {
    assert.equal(handoffSeedSongId(['s0', '', ''], [0, 1, 2]), 's0');
  });

  test('null when nothing resolved', () => {
    assert.equal(handoffSeedSongId(['', ''], [0, 1]), null);
  });
});

describe('handoffExcludedTrackKeys', () => {
  const recs = [
    { trackKey: 'k1', youtubeId: 'y1' },
    { trackKey: 'k2', youtubeId: 'y2' },
    { trackKey: 'k3', youtubeId: null },
  ];

  test('excludes by trackKey or youtubeId', () => {
    assert.deepEqual(
      handoffExcludedTrackKeys({
        recs,
        knownSongs: [{ trackKey: 'k1' }, { youtubeId: 'y2' }],
      }),
      ['k1', 'k2'],
    );
  });

  test('keeps recommendations matching nothing', () => {
    assert.deepEqual(
      handoffExcludedTrackKeys({
        recs,
        knownSongs: [{ trackKey: 'other', youtubeId: 'other-tube' }],
      }),
      [],
    );
  });

  test('null and blank identities never match', () => {
    assert.deepEqual(
      handoffExcludedTrackKeys({
        recs: [{ trackKey: 'k3', youtubeId: '' }],
        knownSongs: [{ trackKey: null, youtubeId: null }, {}],
      }),
      [],
    );
    assert.deepEqual(
      handoffExcludedTrackKeys({ recs, knownSongs: [] }),
      [],
    );
  });
});

describe('planListResolveWindow', () => {
  const ids = ['s0', 's1', 's2', 's3', 's4', 's5'];
  const entry = (listIndex: number, status: ListTapEntryStatus) => ({
    listIndex,
    status,
  });
  const waiting = (indices: number[]) => indices.map((i) => entry(i, 'waiting'));

  function plan(overrides: {
    liveSongIds?: readonly (string | null)[];
    manualFlags?: readonly boolean[];
    activeIndex?: number | null;
    listSongIds?: readonly string[];
    playOrder?: readonly number[];
    entries?: readonly { listIndex: number; status: ListTapEntryStatus }[];
    windowSize?: number;
  }): number[] {
    return planListResolveWindow({
      liveSongIds: ['s0'],
      manualFlags: [false],
      activeIndex: 0,
      listSongIds: ids,
      playOrder: [0, 1, 2, 3, 4, 5],
      entries: waiting([1, 2, 3, 4, 5]),
      ...overrides,
    });
  }

  test('picks the next 3 unplayed in play order (named constant)', () => {
    assert.equal(LIST_RESOLVE_WINDOW, 3);
    assert.deepEqual(plan({}), [1, 2, 3]);
  });

  test('ready-live and resolving/inserting occupy slots; only waiting picks', () => {
    assert.deepEqual(
      plan({
        liveSongIds: ['s0', 's1'],
        manualFlags: [false, false],
        entries: [
          entry(1, 'ready'),
          entry(2, 'resolving'),
          entry(3, 'waiting'),
          entry(4, 'waiting'),
        ],
      }),
      [3],
    );
    assert.deepEqual(
      plan({
        liveSongIds: ['s0', 's1'],
        manualFlags: [false, false],
        entries: [
          entry(1, 'ready'),
          entry(2, 'inserting'),
          entry(3, 'waiting'),
          entry(4, 'waiting'),
        ],
      }),
      [3],
    );
  });

  test('failed entries do not count against the window', () => {
    assert.deepEqual(
      plan({
        entries: [
          entry(1, 'failed'),
          entry(2, 'waiting'),
          entry(3, 'waiting'),
          entry(4, 'waiting'),
          entry(5, 'waiting'),
        ],
      }),
      [2, 3, 4],
    );
  });

  test('ready-but-removed entries slide past instead of blocking', () => {
    // s1 resolved but was removed from the queue: the window covers s2..s4.
    assert.deepEqual(
      plan({
        entries: [
          entry(1, 'ready'),
          entry(2, 'waiting'),
          entry(3, 'waiting'),
          entry(4, 'waiting'),
          entry(5, 'waiting'),
        ],
      }),
      [2, 3, 4],
    );
  });

  test('shuffled play order drives the picks', () => {
    assert.deepEqual(
      plan({
        liveSongIds: ['s2'],
        listSongIds: ids,
        playOrder: [2, 5, 0, 3, 1, 4],
        entries: waiting([0, 1, 3, 4, 5]),
      }),
      [5, 0, 3],
    );
  });

  test('entries at or before the current rank are ignored', () => {
    assert.deepEqual(
      plan({
        liveSongIds: ['s0', 's1', 's2'],
        manualFlags: [false, false, false],
        activeIndex: 2,
        entries: waiting([0, 1, 3, 4, 5]),
      }),
      [3, 4, 5],
    );
  });

  test('a manual current anchors on the last list song before it', () => {
    assert.deepEqual(
      plan({
        liveSongIds: ['s0', 'm1'],
        manualFlags: [false, true],
        activeIndex: 1,
        entries: waiting([1, 2, 3, 4]),
      }),
      [1, 2, 3],
    );
  });

  test('no anchor counts from the head; uncovered indices are skipped', () => {
    assert.deepEqual(
      plan({
        liveSongIds: [null],
        manualFlags: [false],
        activeIndex: 0,
        entries: waiting([0, 1, 2, 3]),
      }),
      [0, 1, 2],
    );
  });

  test('window size zero picks nothing', () => {
    assert.deepEqual(plan({ windowSize: 0 }), []);
  });
});

describe('classifyHandoffCurrent', () => {
  const base = {
    liveSongIds: ['s0', 's1', 'r1'],
    manualFlags: [false, false, false],
    activeIndex: 0,
    listSongIds: ['s0', 's1', ''],
  };

  test('mapped non-manual current is a list song', () => {
    assert.equal(classifyHandoffCurrent(base), 'list');
  });

  test('flagged manual wins even when its song is in the list', () => {
    assert.equal(
      classifyHandoffCurrent({
        ...base,
        activeIndex: 1,
        manualFlags: [false, true, false],
      }),
      'manual',
    );
  });

  test('unmapped non-manual current with an id is radio', () => {
    assert.equal(classifyHandoffCurrent({ ...base, activeIndex: 2 }), 'radio');
  });

  test('nothing/null/out-of-range current is none', () => {
    assert.equal(classifyHandoffCurrent({ ...base, activeIndex: null }), 'none');
    assert.equal(classifyHandoffCurrent({ ...base, activeIndex: 9 }), 'none');
    assert.equal(
      classifyHandoffCurrent({
        liveSongIds: [null],
        manualFlags: [false],
        activeIndex: 0,
        listSongIds: ['s0'],
      }),
      'none',
    );
  });
});

describe('handoffRepeatBlocksFlip', () => {
  test('repeat on a radio current does not block the flip', () => {
    assert.equal(
      handoffRepeatBlocksFlip({ repeatActive: true, currentKind: 'radio' }),
      false,
    );
  });

  test('repeat on list, manual, or unknown currents blocks', () => {
    for (const currentKind of ['list', 'manual', 'none'] as const) {
      assert.equal(
        handoffRepeatBlocksFlip({ repeatActive: true, currentKind }),
        true,
      );
    }
  });

  test('no repeat never blocks', () => {
    for (const currentKind of ['list', 'manual', 'radio', 'none'] as const) {
      assert.equal(
        handoffRepeatBlocksFlip({ repeatActive: false, currentKind }),
        false,
      );
    }
  });
});

describe('handoffExcludedTrackKeys row coverage', () => {
  test('unresolved rows exclude by youtubeId, trackKey, and songId', () => {
    // Row identities as carried before resolution (songId/youtubeId/trackKey
    // all present on the row, nothing in the track map yet).
    const rows = [
      { songId: 's9', youtubeId: 'y9', trackKey: 'k9' },
      { songId: 's10' },
    ];
    assert.deepEqual(
      handoffExcludedTrackKeys({
        recs: [
          { trackKey: 'other-1', youtubeId: 'y9' },
          { trackKey: 'k9' },
          { trackKey: 'other-2', songId: 's10' },
          { trackKey: 'keep', youtubeId: 'elsewhere' },
        ],
        knownSongs: rows,
      }),
      ['other-1', 'k9', 'other-2'],
    );
  });

  test('resolved songs and rows union without double-excluding blanks', () => {
    assert.deepEqual(
      handoffExcludedTrackKeys({
        recs: [{ trackKey: 'k1', songId: '' }],
        knownSongs: [
          { trackKey: 'k1' },
          { songId: 's1', youtubeId: null, trackKey: null },
        ],
      }),
      ['k1'],
    );
  });
});
