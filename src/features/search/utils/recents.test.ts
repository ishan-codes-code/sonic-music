// --------------------------------------------------------------------------
// Tests for the mixed-recents rules: identity is (type, id) — plus
// provider for artists — legacy rows without a type count as songs (and
// without a source as iTunes), newest first, capped at 20.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   NODE_PATH=<repo>/node_modules node --test /tmp/sonic-test-build/src/features/search/utils/recents.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addRecentItem,
  effectiveRecentSource,
  effectiveRecentType,
  recentItemKey,
  removeRecentEntry,
} from './recents';

type Row = { id: string; type?: string; source?: string };

describe('effectiveRecentType', () => {
  test('returns the stored type when present', () => {
    assert.equal(effectiveRecentType({ id: '1', type: 'album' }), 'album');
    assert.equal(effectiveRecentType({ id: '1', type: 'artist' }), 'artist');
    assert.equal(effectiveRecentType({ id: '1', type: 'song' }), 'song');
  });

  test('legacy rows without a type are songs', () => {
    assert.equal(effectiveRecentType({ id: '1' }), 'song');
    assert.equal(effectiveRecentType({ id: '1', type: undefined }), 'song');
  });
});

describe('effectiveRecentSource', () => {
  test('returns the stored provider when present', () => {
    assert.equal(effectiveRecentSource({ id: '1', source: 'deezer' }), 'deezer');
    assert.equal(effectiveRecentSource({ id: '1', source: 'itunes' }), 'itunes');
  });

  test('legacy rows without a source are iTunes', () => {
    assert.equal(effectiveRecentSource({ id: '1' }), 'itunes');
    assert.equal(effectiveRecentSource({ id: '1', source: undefined }), 'itunes');
  });
});

describe('recentItemKey', () => {
  test('keys by type + id so cross-type id collisions stay distinct', () => {
    assert.equal(recentItemKey({ id: '42', type: 'song' }), 'song:42');
    assert.equal(recentItemKey({ id: '42', type: 'album' }), 'album:42');
    assert.equal(recentItemKey({ id: '42' }), 'song:42');
    assert.notEqual(
      recentItemKey({ id: '42', type: 'album' }),
      recentItemKey({ id: '42', type: 'song' }),
    );
  });

  test('artist keys include the provider so cross-catalog ids stay distinct', () => {
    assert.equal(
      recentItemKey({ id: '42', type: 'artist', source: 'deezer' }),
      'artist:deezer:42',
    );
    assert.equal(
      recentItemKey({ id: '42', type: 'artist', source: 'itunes' }),
      'artist:itunes:42',
    );
    assert.notEqual(
      recentItemKey({ id: '42', type: 'artist', source: 'deezer' }),
      recentItemKey({ id: '42', type: 'artist', source: 'itunes' }),
    );
    // Undefined source is the iTunes default: same key as explicit itunes.
    assert.equal(
      recentItemKey({ id: '42', type: 'artist' }),
      'artist:itunes:42',
    );
  });
});

describe('addRecentItem', () => {
  test('prepends the newest entry', () => {
    const next = addRecentItem([{ id: '1', type: 'song' }], {
      id: '2',
      type: 'album',
    });
    assert.deepEqual(next, [
      { id: '2', type: 'album' },
      { id: '1', type: 'song' },
    ]);
  });

  test('re-adding the same type + id moves it to the front, no duplicate', () => {
    const list: Row[] = [
      { id: '1', type: 'song' },
      { id: '2', type: 'song' },
    ];
    const next = addRecentItem(list, { id: '2', type: 'song' });
    assert.deepEqual(next, [
      { id: '2', type: 'song' },
      { id: '1', type: 'song' },
    ]);
  });

  test('same id under a different type coexists', () => {
    const next = addRecentItem([{ id: '7', type: 'song' }], {
      id: '7',
      type: 'album',
    });
    assert.deepEqual(next, [
      { id: '7', type: 'album' },
      { id: '7', type: 'song' },
    ]);
  });

  test('legacy typeless entry dedupes against an explicit song', () => {
    const next = addRecentItem([{ id: '3' }], { id: '3', type: 'song' });
    assert.deepEqual(next, [{ id: '3', type: 'song' }]);
  });

  test('same artist id under a different provider coexists', () => {
    const next = addRecentItem([{ id: '7', type: 'artist', source: 'deezer' }], {
      id: '7',
      type: 'artist',
    });
    assert.deepEqual(next, [
      { id: '7', type: 'artist' },
      { id: '7', type: 'artist', source: 'deezer' },
    ]);
  });

  test('same artist id + provider dedupes; undefined source counts as iTunes', () => {
    const next = addRecentItem([{ id: '7', type: 'artist' }], {
      id: '7',
      type: 'artist',
      source: 'itunes',
    });
    assert.deepEqual(next, [{ id: '7', type: 'artist', source: 'itunes' }]);
  });

  test('caps the list at 20, dropping the oldest', () => {
    const list: Row[] = Array.from({ length: 20 }, (_, i) => ({
      id: `${i}`,
      type: 'song',
    }));
    const next = addRecentItem(list, { id: 'new', type: 'artist' });
    assert.equal(next.length, 20);
    assert.equal(next[0]?.id, 'new');
    assert.equal(next.some((e) => e.id === '19'), false);
    assert.equal(next.some((e) => e.id === '0'), true);
  });
});

describe('removeRecentEntry', () => {
  const list: Row[] = [
    { id: '7', type: 'album' },
    { id: '7', type: 'song' },
    { id: '8', type: 'artist' },
  ];

  test('with a type, removes only that type + id', () => {
    assert.deepEqual(removeRecentEntry(list, '7', 'album'), [
      { id: '7', type: 'song' },
      { id: '8', type: 'artist' },
    ]);
  });

  test('without a type, removes by id alone (legacy callers)', () => {
    assert.deepEqual(removeRecentEntry(list, '7'), [
      { id: '8', type: 'artist' },
    ]);
  });

  test('legacy typeless entry is removed as a song', () => {
    assert.deepEqual(removeRecentEntry([{ id: '3' }], '3', 'song'), []);
  });

  test('artist removal matches on provider too', () => {
    const artists: Row[] = [
      { id: '9', type: 'artist', source: 'deezer' },
      { id: '9', type: 'artist', source: 'itunes' },
      { id: '9', type: 'song' },
    ];
    assert.deepEqual(removeRecentEntry(artists, '9', 'artist', 'deezer'), [
      { id: '9', type: 'artist', source: 'itunes' },
      { id: '9', type: 'song' },
    ]);
    // Undefined source targets the iTunes artist.
    assert.deepEqual(removeRecentEntry(artists, '9', 'artist'), [
      { id: '9', type: 'artist', source: 'deezer' },
      { id: '9', type: 'song' },
    ]);
  });

  test('missing id leaves the list unchanged', () => {
    assert.deepEqual(removeRecentEntry(list, 'missing', 'song'), list);
  });
});
