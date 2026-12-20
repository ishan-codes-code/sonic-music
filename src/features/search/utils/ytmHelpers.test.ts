// --------------------------------------------------------------------------
// Tests for mapYtmResult: backend /search items -> CleanedSearchResult rows
// with source 'ytm'.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/search/utils/ytmHelpers.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mapYtmResult } from './ytmHelpers';
import type { YtmSearchItem } from './ytmHelpers';

describe('mapYtmResult', () => {
  test('maps a full item', () => {
    const item: YtmSearchItem = {
      youtubeId: 'dQw4w9WgXcQ',
      trackName: 'Blinding Lights',
      artistName: 'The Weeknd',
      albumName: 'After Hours',
      durationSec: 203,
      image: 'https://example.com/art.jpg',
      source: 'ytm',
    };

    assert.deepEqual(mapYtmResult(item), {
      id: 'dQw4w9WgXcQ',
      title: 'Blinding Lights',
      artist: 'The Weeknd',
      album: 'After Hours',
      artwork: 'https://example.com/art.jpg',
      preview: '',
      duration: '3:23',
      durationSec: 203,
      year: '',
      genre: '',
      type: 'song',
      source: 'ytm',
      youtubeId: 'dQw4w9WgXcQ',
    });
  });

  test('null album/image/duration degrade to row defaults', () => {
    const row = mapYtmResult({
      youtubeId: 'dQw4w9WgXcQ',
      trackName: 'Blinding Lights',
      artistName: 'The Weeknd',
      albumName: null,
      durationSec: null,
      image: null,
      source: 'ytm',
    });

    assert.equal(row.album, '');
    assert.equal(row.artwork, undefined);
    assert.equal(row.duration, '0:00');
    assert.equal(row.durationSec, undefined);
    assert.equal(row.source, 'ytm');
    assert.equal(row.youtubeId, 'dQw4w9WgXcQ');
  });
});
