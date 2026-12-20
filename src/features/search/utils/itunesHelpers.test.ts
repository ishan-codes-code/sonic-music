// --------------------------------------------------------------------------
// Tests for mapItunesAlbumResult and mapItunesArtistResult: iTunes album /
// artist search items -> album/artist-typed CleanedSearchResult rows.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/search/utils/itunesHelpers.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mapItunesAlbumResult, mapItunesArtistResult } from './itunesHelpers';
import type { ItunesAlbumResult, ItunesArtistResult } from '../types';

function makeAlbum(overrides: Partial<ItunesAlbumResult> = {}): ItunesAlbumResult {
  return {
    wrapperType: 'collection',
    artistId: 123,
    artistName: 'The Weeknd',
    collectionId: 456,
    collectionName: 'After Hours',
    artworkUrl100: 'https://example.com/art/100x100bb.jpg',
    releaseDate: '2020-03-20T07:00:00Z',
    primaryGenreName: 'R&B/Soul',
    trackCount: 14,
    ...overrides,
  };
}

describe('mapItunesAlbumResult', () => {
  test('maps a full item', () => {
    assert.deepEqual(mapItunesAlbumResult(makeAlbum()), {
      id: '456',
      title: 'After Hours',
      artist: 'The Weeknd',
      album: 'After Hours',
      artwork: 'https://example.com/art/600x600bb.jpg',
      preview: '',
      duration: '',
      year: '2020',
      genre: 'R&B/Soul',
      type: 'album',
    });
  });

  test('missing artwork, release date, and genre degrade to row defaults', () => {
    const row = mapItunesAlbumResult(
      makeAlbum({ artworkUrl100: undefined, releaseDate: undefined, primaryGenreName: undefined }),
    );

    assert.equal(row.artwork, undefined);
    assert.equal(row.year, '');
    assert.equal(row.genre, '');
    assert.equal(row.type, 'album');
  });

  test('extracts the year from the release date', () => {
    const row = mapItunesAlbumResult(
      makeAlbum({ releaseDate: '1991-09-24T07:00:00Z' }),
    );

    assert.equal(row.year, '1991');
  });

  test('missing names degrade to empty strings without crashing', () => {
    const row = mapItunesAlbumResult(
      makeAlbum({
        collectionName: undefined as unknown as string,
        artistName: undefined as unknown as string,
      }),
    );

    assert.equal(row.id, '456');
    assert.equal(row.title, '');
    assert.equal(row.artist, '');
    assert.equal(row.album, '');
    assert.equal(row.type, 'album');
  });
});

function makeArtist(overrides: Partial<ItunesArtistResult> = {}): ItunesArtistResult {
  return {
    wrapperType: 'artist',
    artistId: 789,
    artistName: 'The Weeknd',
    artistType: 'Artist',
    primaryGenreName: 'R&B/Soul',
    artworkUrl100: 'https://example.com/art/100x100bb.jpg',
    ...overrides,
  };
}

describe('mapItunesArtistResult', () => {
  test('maps a full item', () => {
    assert.deepEqual(mapItunesArtistResult(makeArtist()), {
      id: '789',
      title: 'The Weeknd',
      artist: 'The Weeknd',
      album: '',
      artwork: 'https://example.com/art/600x600bb.jpg',
      preview: '',
      duration: '',
      year: '',
      genre: 'R&B/Soul',
      type: 'artist',
    });
  });

  test('missing genre and artwork degrade to row defaults', () => {
    const row = mapItunesArtistResult(
      makeArtist({ primaryGenreName: undefined, artworkUrl100: undefined }),
    );

    assert.equal(row.genre, '');
    assert.equal(row.artwork, undefined);
    assert.equal(row.type, 'artist');
  });

  test('missing artistName degrades to empty strings without crashing', () => {
    const row = mapItunesArtistResult(
      makeArtist({ artistName: undefined as unknown as string }),
    );

    assert.equal(row.id, '789');
    assert.equal(row.title, '');
    assert.equal(row.artist, '');
    assert.equal(row.type, 'artist');
  });
});
