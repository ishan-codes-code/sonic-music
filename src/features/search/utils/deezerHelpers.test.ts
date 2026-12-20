// --------------------------------------------------------------------------
// Tests for mapDeezerArtistSearchResult: Deezer /search/artist items ->
// artist-typed CleanedSearchResult rows with source 'deezer'.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/search/utils/deezerHelpers.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mapDeezerArtistSearchResult } from './deezerHelpers';
import type { DeezerArtistSearchItem } from './deezerHelpers';

describe('mapDeezerArtistSearchResult', () => {
  test('maps a full item, preferring picture_big', () => {
    assert.deepEqual(
      mapDeezerArtistSearchResult({
        id: 12246,
        name: 'The Weeknd',
        picture_small: 'https://example.com/small.jpg',
        picture_medium: 'https://example.com/medium.jpg',
        picture_big: 'https://example.com/big.jpg',
        picture_xl: 'https://example.com/xl.jpg',
        nb_fan: 1400000,
      }),
      {
        id: '12246',
        title: 'The Weeknd',
        artist: 'The Weeknd',
        album: '',
        artwork: 'https://example.com/big.jpg',
        preview: '',
        duration: '',
        year: '',
        genre: '',
        type: 'artist',
        source: 'deezer',
      },
    );
  });

  test('falls back through picture_medium to picture_xl', () => {
    assert.equal(
      mapDeezerArtistSearchResult({ id: 1, name: 'A', picture_medium: 'https://example.com/m.jpg' })
        .artwork,
      'https://example.com/m.jpg',
    );
    assert.equal(
      mapDeezerArtistSearchResult({ id: 1, name: 'A', picture_xl: 'https://example.com/x.jpg' })
        .artwork,
      'https://example.com/x.jpg',
    );
  });

  test('missing pictures degrade to undefined artwork', () => {
    const row = mapDeezerArtistSearchResult({ id: 1, name: 'A' } as DeezerArtistSearchItem);
    assert.equal(row.artwork, undefined);
    assert.equal(row.source, 'deezer');
    assert.equal(row.type, 'artist');
  });

  test('missing name degrades to empty strings without crashing', () => {
    const row = mapDeezerArtistSearchResult({
      id: 1,
      name: undefined as unknown as string,
    });
    assert.equal(row.id, '1');
    assert.equal(row.title, '');
    assert.equal(row.artist, '');
    assert.equal(row.type, 'artist');
  });
});
