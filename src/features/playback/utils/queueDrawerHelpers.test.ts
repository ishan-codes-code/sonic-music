// --------------------------------------------------------------------------
// Tests for the pure queue-drawer helpers the drawer runs (live-queue row
// lookup by song identity, stable row keys, adding-more footer visibility).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/playback/utils/queueDrawerHelpers.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRowKey,
  buildUpcomingRowModels,
  findRowIndexAfterActive,
  getDrawerItemId,
  getDrawerArtworkKey,
  getOccurrenceInList,
  getUpcomingRowKey,
  hasSameQueueDisplaySequence,
  shouldShowAddingMore,
  shouldShowQueueList,
} from './queueDrawerHelpers';

describe('getDrawerItemId', () => {
  test('prefers mediaId, then song id, then title', () => {
    assert.equal(
      getDrawerItemId({ mediaId: 'm', song: { id: 's' }, title: 't' }),
      'm',
    );
    assert.equal(getDrawerItemId({ song: { id: 's' }, title: 't' }), 's');
    assert.equal(getDrawerItemId({ title: 't' }), 't');
    assert.equal(getDrawerItemId({}), '');
  });
});

describe('getOccurrenceInList', () => {
  const item = (mediaId: string) => ({ mediaId });

  test('counts 1-based occurrences within the list head', () => {
    const items = [item('a'), item('b'), item('a')];
    assert.equal(getOccurrenceInList(items, 0), 1);
    assert.equal(getOccurrenceInList(items, 1), 1);
    assert.equal(getOccurrenceInList(items, 2), 2);
  });

  test('returns 0 for out-of-range indices', () => {
    const items = [item('a')];
    assert.equal(getOccurrenceInList(items, -1), 0);
    assert.equal(getOccurrenceInList(items, 1), 0);
    assert.equal(getOccurrenceInList([], 0), 0);
  });
});

describe('buildRowKey and getUpcomingRowKey', () => {
  const item = (mediaId: string) => ({ mediaId });

  test('keys are mediaId plus occurrence, not list index', () => {
    assert.equal(buildRowKey('song-a', 1), 'song-a::1');
    assert.equal(buildRowKey('song-a', 2), 'song-a::2');

    const upcoming = [item('a'), item('b'), item('a')];
    assert.equal(getUpcomingRowKey(upcoming, 0), 'a::1');
    assert.equal(getUpcomingRowKey(upcoming, 1), 'b::1');
    assert.equal(getUpcomingRowKey(upcoming, 2), 'a::2');
  });

  test('unique songs keep their keys when the head shifts', () => {
    // Active advances past the first upcoming row: the rest keep order, so
    // occurrence-1 keys are unchanged where index-based keys would all move.
    const before = [item('a'), item('b'), item('c')];
    const after = [item('b'), item('c')];
    assert.equal(getUpcomingRowKey(before, 1), 'b::1');
    assert.equal(getUpcomingRowKey(after, 0), 'b::1');
    assert.equal(getUpcomingRowKey(before, 2), 'c::1');
    assert.equal(getUpcomingRowKey(after, 1), 'c::1');
  });
});

describe('findRowIndexAfterActive', () => {
  const item = (mediaId?: string | null) => ({ mediaId });

  test('finds the song strictly after the active item', () => {
    const queue = [item('a'), item('b'), item('c')];
    assert.equal(findRowIndexAfterActive(queue, 0, 'b', 1), 1);
    assert.equal(findRowIndexAfterActive(queue, 0, 'c', 1), 2);
    // The active item itself never matches, nor anything before it.
    assert.equal(findRowIndexAfterActive(queue, 1, 'a', 1), -1);
    assert.equal(findRowIndexAfterActive(queue, 1, 'b', 1), -1);
  });

  test('matches the row’s occurrence among duplicates', () => {
    const queue = [item('x'), item('a'), item('b'), item('a')];
    assert.equal(findRowIndexAfterActive(queue, 0, 'a', 1), 1);
    assert.equal(findRowIndexAfterActive(queue, 0, 'a', 2), 3);
    assert.equal(findRowIndexAfterActive(queue, 0, 'a', 3), -1);
    // A removed first duplicate drops the second occurrence: gone, refresh.
    const trimmed = [item('x'), item('b'), item('a')];
    assert.equal(findRowIndexAfterActive(trimmed, 0, 'a', 2), -1);
    assert.equal(findRowIndexAfterActive(trimmed, 0, 'a', 1), 2);
  });

  test('returns -1 when the song is gone', () => {
    const queue = [item('a'), item('b')];
    assert.equal(findRowIndexAfterActive(queue, 0, 'gone', 1), -1);
    assert.equal(findRowIndexAfterActive(queue, 1, 'b', 1), -1);
    assert.equal(findRowIndexAfterActive([], 0, 'a', 1), -1);
  });

  test('searches from the head when nothing is active', () => {
    const queue = [item('a'), item('b')];
    assert.equal(findRowIndexAfterActive(queue, null, 'a', 1), 0);
    assert.equal(findRowIndexAfterActive(queue, undefined, 'b', 1), 1);
  });

  test('rejects invalid occurrences', () => {
    const queue = [item('a')];
    assert.equal(findRowIndexAfterActive(queue, null, 'a', 0), -1);
    assert.equal(findRowIndexAfterActive(queue, null, 'a', -1), -1);
  });
});

describe('shouldShowAddingMore', () => {
  const track = (status: string) => ({ status });

  test('shows in radio mode while upcoming is short and work remains', () => {
    assert.equal(
      shouldShowAddingMore({
        queueType: 'radio',
        upcomingCount: 0,
        smartTracks: [track('resolving')],
      }),
      true,
    );
    assert.equal(
      shouldShowAddingMore({
        queueType: 'radio',
        upcomingCount: 6,
        smartTracks: [track('failed'), track('ready')],
      }),
      true,
    );
    assert.equal(
      shouldShowAddingMore({
        queueType: 'radio',
        upcomingCount: 3,
        smartTracks: [track('enriching'), track('failed')],
      }),
      true,
    );
  });

  test('shows in list mode only while resolving or inserting', () => {
    assert.equal(
      shouldShowAddingMore({
        queueType: 'list',
        upcomingCount: 1,
        smartTracks: [],
        listEntries: [track('waiting'), track('ready')],
      }),
      false,
    );
    assert.equal(
      shouldShowAddingMore({
        queueType: 'list',
        upcomingCount: 0,
        smartTracks: [],
        listEntries: [track('resolving'), track('waiting')],
      }),
      true,
    );
    assert.equal(
      shouldShowAddingMore({
        queueType: 'list',
        upcomingCount: 0,
        smartTracks: [],
        listEntries: [track('inserting')],
      }),
      true,
    );
    // Ready list entries are already committed — only live work counts.
    assert.equal(
      shouldShowAddingMore({
        queueType: 'list',
        upcomingCount: 1,
        smartTracks: [],
        listEntries: [track('ready'), track('failed')],
      }),
      false,
    );
    assert.equal(
      shouldShowAddingMore({
        queueType: 'list',
        upcomingCount: 0,
        smartTracks: [],
        listEntries: [],
      }),
      false,
    );
  });

  test('hides outside radio and list mode', () => {
    for (const queueType of ['manual', 'playlist', '']) {
      assert.equal(
        shouldShowAddingMore({
          queueType,
          upcomingCount: 0,
          smartTracks: [track('resolving')],
        }),
        false,
      );
    }
  });

  test('hides once 7 songs are upcoming, pending work or not', () => {
    // Pending tracks alone must not keep the line on.
    assert.equal(
      shouldShowAddingMore({
        queueType: 'radio',
        upcomingCount: 7,
        smartTracks: [track('enriching'), track('resolving')],
      }),
      false,
    );
    assert.equal(
      shouldShowAddingMore({
        queueType: 'radio',
        upcomingCount: 12,
        smartTracks: [track('ready')],
      }),
      false,
    );
  });

  test('hides when no non-failed tracks remain', () => {
    assert.equal(
      shouldShowAddingMore({
        queueType: 'radio',
        upcomingCount: 2,
        smartTracks: [track('failed'), track('failed')],
      }),
      false,
    );
    assert.equal(
      shouldShowAddingMore({
        queueType: 'radio',
        upcomingCount: 0,
        smartTracks: [],
      }),
      false,
    );
  });
});

describe('buildUpcomingRowModels', () => {
  const noHeaders = {
    showManualHeader: false,
    showRadioHeader: false,
    showUpNextHeader: false,
    manualCount: 0,
  };

  test('matches getUpcomingRowKey/getOccurrenceInList per index, incl. duplicates', () => {
    const upcoming = [
      { mediaId: 'a' },
      { mediaId: 'b' },
      { mediaId: 'a' },
      { mediaId: 'c' },
      { mediaId: 'b' },
      { mediaId: 'a' },
    ];
    const models = buildUpcomingRowModels(upcoming, noHeaders);
    assert.equal(models.length, upcoming.length);
    for (let i = 0; i < upcoming.length; i++) {
      assert.equal(models[i].key, getUpcomingRowKey(upcoming, i));
      assert.equal(models[i].mediaId, getDrawerItemId(upcoming[i]));
      assert.equal(models[i].occurrence, getOccurrenceInList(upcoming, i));
      assert.equal(models[i].item, upcoming[i]);
    }
    assert.deepEqual(
      models.map((m) => m.key),
      ['a::1', 'b::1', 'a::2', 'c::1', 'b::2', 'a::3'],
    );
  });

  test('uses the id fallbacks (song id, title) like the old per-row path', () => {
    const upcoming = [{ song: { id: 's' } }, { title: 't' }, {}];
    const models = buildUpcomingRowModels(upcoming, noHeaders);
    assert.deepEqual(
      models.map((m) => [m.key, m.mediaId]),
      [
        ['s::1', 's'],
        ['t::1', 't'],
        ['::1', ''],
      ],
    );
  });

  test('returns [] for an empty upcoming list', () => {
    assert.deepEqual(buildUpcomingRowModels([], noHeaders), []);
  });

  test('heads row 0 with the winning header label', () => {
    const upcoming = [{ mediaId: 'a' }, { mediaId: 'b' }];
    const cases = [
      [{ ...noHeaders, showManualHeader: true }, 'NEXT IN QUEUE'],
      [{ ...noHeaders, showRadioHeader: true }, 'NEXT FROM RADIO'],
      [{ ...noHeaders, showUpNextHeader: true }, 'UP NEXT'],
      [noHeaders, null],
    ] as const;
    for (const [flags, label] of cases) {
      const models = buildUpcomingRowModels(upcoming, flags);
      assert.equal(models[0].sectionLabel, label);
      assert.equal(models[1].sectionLabel, null);
    }
  });

  test('labels the manual/radio boundary row, and only it', () => {
    const upcoming = [
      { mediaId: 'a' },
      { mediaId: 'b' },
      { mediaId: 'c' },
    ];
    const models = buildUpcomingRowModels(upcoming, {
      ...noHeaders,
      showManualHeader: true,
      showRadioHeader: true,
      manualCount: 2,
    });
    assert.deepEqual(
      models.map((m) => m.sectionLabel),
      ['NEXT IN QUEUE', null, 'NEXT FROM RADIO'],
    );
  });

  test('no boundary label without a radio section or with manualCount 0', () => {
    const upcoming = [{ mediaId: 'a' }, { mediaId: 'b' }];
    const noRadio = buildUpcomingRowModels(upcoming, {
      ...noHeaders,
      showManualHeader: true,
      manualCount: 1,
    });
    assert.deepEqual(
      noRadio.map((m) => m.sectionLabel),
      ['NEXT IN QUEUE', null],
    );
    const zeroManual = buildUpcomingRowModels(upcoming, {
      ...noHeaders,
      showRadioHeader: true,
      manualCount: 0,
    });
    assert.deepEqual(
      zeroManual.map((m) => m.sectionLabel),
      ['NEXT FROM RADIO', null],
    );
  });

  test('manualCount past the end labels nothing extra', () => {
    const upcoming = [{ mediaId: 'a' }];
    const models = buildUpcomingRowModels(upcoming, {
      ...noHeaders,
      showRadioHeader: true,
      manualCount: 5,
    });
    assert.deepEqual(
      models.map((m) => m.sectionLabel),
      ['NEXT FROM RADIO'],
    );
  });
});

describe('hasSameQueueDisplaySequence', () => {
  test('equal sequences, compared by song identity', () => {
    const a = [{ mediaId: 'x' }, { song: { id: 's' } }, { title: 't' }];
    const b = [{ mediaId: 'x' }, { song: { id: 's' } }, { title: 't' }];
    assert.equal(hasSameQueueDisplaySequence(a, b), true);
  });

  test('different order, content, or length', () => {
    assert.equal(
      hasSameQueueDisplaySequence([{ mediaId: 'a' }], [{ mediaId: 'b' }]),
      false,
    );
    assert.equal(
      hasSameQueueDisplaySequence(
        [{ mediaId: 'a' }, { mediaId: 'b' }],
        [{ mediaId: 'b' }, { mediaId: 'a' }],
      ),
      false,
    );
    assert.equal(
      hasSameQueueDisplaySequence(
        [{ mediaId: 'a' }],
        [{ mediaId: 'a' }, { mediaId: 'b' }],
      ),
      false,
    );
  });

  test('two empty queues match', () => {
    assert.equal(hasSameQueueDisplaySequence([], []), true);
  });

  test('same media ids but changed artwork do not match (correction swap)', () => {
    assert.equal(
      hasSameQueueDisplaySequence(
        [{ mediaId: 'a', artworkUrl: 'https://img/old.jpg' }],
        [{ mediaId: 'a', artworkUrl: 'https://img/new.jpg' }],
      ),
      false,
    );
  });

  test('same media ids and artwork match, even across rebuilt objects', () => {
    assert.equal(
      hasSameQueueDisplaySequence(
        [
          {
            mediaId: 'a',
            artworkUrl: { uri: 'https://img/a.jpg', headers: { h: '1' } },
          },
        ],
        [
          {
            mediaId: 'a',
            artworkUrl: { uri: 'https://img/a.jpg', headers: { h: '2' } },
          },
        ],
      ),
      true,
    );
  });
});

describe('shouldShowQueueList', () => {
  test('false until the animation gate passes, even when seeded', () => {
    assert.equal(shouldShowQueueList(false, false, 5), false);
    assert.equal(shouldShowQueueList(false, true, 5), false);
  });

  test('true at the gate when the seed already holds rows', () => {
    assert.equal(shouldShowQueueList(true, false, 3), true);
  });

  test('true at the gate once the first fetch settled, even when empty', () => {
    assert.equal(shouldShowQueueList(true, true, 0), true);
  });

  test('false on a true cold start: gate passed, no fetch, no seed', () => {
    assert.equal(shouldShowQueueList(true, false, 0), false);
  });
});

describe('getDrawerArtworkKey', () => {
  test('strings and numbers pass through; objects reduce to uri', () => {
    assert.equal(getDrawerArtworkKey('https://img/a.jpg'), 'https://img/a.jpg');
    assert.equal(getDrawerArtworkKey(42), 42);
    assert.equal(
      getDrawerArtworkKey({ uri: 'https://img/a.jpg', headers: {} }),
      'https://img/a.jpg',
    );
    assert.equal(getDrawerArtworkKey({ uri: 7 }), 7);
  });

  test('missing or unusable artwork yields undefined', () => {
    assert.equal(getDrawerArtworkKey(undefined), undefined);
    assert.equal(getDrawerArtworkKey(null), undefined);
    assert.equal(getDrawerArtworkKey({}), undefined);
    assert.equal(getDrawerArtworkKey({ uri: null }), undefined);
  });
});
