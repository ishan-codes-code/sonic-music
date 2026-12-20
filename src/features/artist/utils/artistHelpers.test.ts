// --------------------------------------------------------------------------
// Tests for the artist-page pure helpers: fan-count formatting, song
// column chunking, Deezer candidate matching, release classification +
// ordering, and the iTunes Lookup mappers.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/artist/utils/artistHelpers.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkSongsIntoColumns,
  classifyReleaseKind,
  formatFanCount,
  isArtistNameEquivalent,
  mapItunesLookupCollection,
  mapItunesLookupTrack,
  matchDeezerArtist,
  normalizeArtistName,
  sortArtistReleases,
} from './artistHelpers';
import type {
  ArtistRelease,
  DeezerArtistCandidate,
} from '../types';
import type {
  ItunesAlbumResult,
  ItunesSongResult,
} from '@/features/search/types';

describe('formatFanCount', () => {
  test('millions use one decimal with trailing .0 trimmed', () => {
    assert.equal(formatFanCount(1_400_000), '1.4M fans');
    assert.equal(formatFanCount(1_000_000), '1M fans');
    assert.equal(formatFanCount(12_345_678), '12.3M fans');
  });

  test('thousands use K with trailing .0 trimmed', () => {
    assert.equal(formatFanCount(82_000), '82K fans');
    assert.equal(formatFanCount(1_200), '1.2K fans');
    assert.equal(formatFanCount(999_999), '1000K fans');
  });

  test('small counts render raw with the fans suffix', () => {
    assert.equal(formatFanCount(420), '420 fans');
    assert.equal(formatFanCount(1), '1 fans');
  });

  test('zero, negative, null, and non-finite counts return null', () => {
    assert.equal(formatFanCount(0), null);
    assert.equal(formatFanCount(-50), null);
    assert.equal(formatFanCount(null), null);
    assert.equal(formatFanCount(undefined), null);
    assert.equal(formatFanCount(NaN), null);
    assert.equal(formatFanCount(Infinity), null);
  });
});

describe('chunkSongsIntoColumns', () => {
  test('splits into full columns of 4 with a short tail', () => {
    assert.deepEqual(chunkSongsIntoColumns([1, 2, 3, 4, 5, 6, 7, 8, 9]), [
      [1, 2, 3, 4],
      [5, 6, 7, 8],
      [9],
    ]);
  });

  test('fewer songs than a column yields one column', () => {
    assert.deepEqual(chunkSongsIntoColumns(['a', 'b']), [['a', 'b']]);
  });

  test('empty input yields no columns', () => {
    assert.deepEqual(chunkSongsIntoColumns([]), []);
  });
});

describe('normalizeArtistName', () => {
  test('lowercases, trims, and collapses whitespace', () => {
    assert.equal(normalizeArtistName('  The   Weeknd '), 'the weeknd');
  });

  test('strips diacritics but keeps punctuation', () => {
    assert.equal(normalizeArtistName('Beyoncé!'), 'beyonce!');
  });
});

describe('isArtistNameEquivalent', () => {
  test('accepts exact matches across casing and whitespace', () => {
    assert.equal(isArtistNameEquivalent('The Weeknd', 'the weeknd'), true);
    assert.equal(isArtistNameEquivalent('  Adele  ', 'adele'), true);
  });

  test('bridges punctuation, hyphen, and spacing differences', () => {
    assert.equal(isArtistNameEquivalent('JAY Z', 'JAŸ-Z'), true);
    assert.equal(isArtistNameEquivalent('AC/DC', 'ACDC'), true);
  });

  test('rejects unrelated names', () => {
    assert.equal(isArtistNameEquivalent('Adele', 'Hello Adele Tribute'), false);
    assert.equal(isArtistNameEquivalent('Drake', 'Drake Bell'), false);
  });

  test('blank and punctuation-only names never match a real name', () => {
    assert.equal(isArtistNameEquivalent('', 'adele'), false);
    assert.equal(isArtistNameEquivalent('!!!', '???'), false);
  });
});

function makeCandidate(name: string, id = 1): DeezerArtistCandidate {
  return { id, name };
}

describe('matchDeezerArtist', () => {
  test('prefers the exact normalized match', () => {
    const weeknd = makeCandidate('The Weeknd', 1);
    const result = matchDeezerArtist('the weeknd', [
      makeCandidate('Weeknd Tribute', 2),
      weeknd,
    ]);
    assert.equal(result, weeknd);
  });

  test('matches across casing, whitespace, and diacritics', () => {
    const result = matchDeezerArtist('  BEYONCÉ ', [makeCandidate('Beyonce', 7)]);
    assert.equal(result?.id, 7);
  });

  test('accepts a punctuation-stripped match', () => {
    const result = matchDeezerArtist('AC/DC', [makeCandidate('ACDC', 3)]);
    assert.equal(result?.id, 3);
  });

  test('rejects mismatched artists', () => {
    assert.equal(
      matchDeezerArtist('Adele', [makeCandidate('Adeline', 4), makeCandidate('Adele Tribute', 5)]),
      null,
    );
  });

  test('empty target or empty candidates return null', () => {
    assert.equal(matchDeezerArtist('   ', [makeCandidate('Adele', 4)]), null);
    assert.equal(matchDeezerArtist('Adele', []), null);
  });
});

describe('classifyReleaseKind', () => {
  test('single by track count or name suffix', () => {
    assert.equal(classifyReleaseKind('Blinding Lights', 1), 'single');
    assert.equal(classifyReleaseKind('Blinding Lights - Single', 2), 'single');
    assert.equal(classifyReleaseKind('Blinding Lights - Single', undefined), 'single');
  });

  test('ep needs a short track count and the EP suffix', () => {
    assert.equal(classifyReleaseKind('After Hours - EP', 5), 'ep');
    assert.equal(classifyReleaseKind('After Hours - EP', undefined), 'album');
    assert.equal(classifyReleaseKind('After Hours - EP', 9), 'album');
    assert.equal(classifyReleaseKind('After Hours', 5), 'album');
  });

  test('everything else is an album', () => {
    assert.equal(classifyReleaseKind('After Hours', 14), 'album');
    assert.equal(classifyReleaseKind('After Hours', undefined), 'album');
  });
});

function makeRelease(overrides: Partial<ArtistRelease> & { id: string }): ArtistRelease {
  return {
    title: 'Release',
    artwork: undefined,
    releaseDate: undefined,
    year: '',
    genre: '',
    kind: 'album',
    trackCount: undefined,
    ...overrides,
  };
}

describe('sortArtistReleases', () => {
  test('albums first (newest first), then eps and singles (newest first)', () => {
    const sorted = sortArtistReleases([
      makeRelease({ id: 's1', kind: 'single', releaseDate: '2024-01-01T00:00:00Z' }),
      makeRelease({ id: 'a-old', kind: 'album', releaseDate: '2019-01-01T00:00:00Z' }),
      makeRelease({ id: 'e1', kind: 'ep', releaseDate: '2021-01-01T00:00:00Z' }),
      makeRelease({ id: 'a-new', kind: 'album', releaseDate: '2022-01-01T00:00:00Z' }),
    ]);
    assert.deepEqual(
      sorted.map((r) => r.id),
      ['a-new', 'a-old', 's1', 'e1'],
    );
  });

  test('dedupes by id keeping the first occurrence', () => {
    const sorted = sortArtistReleases([
      makeRelease({ id: 'a', title: 'First', releaseDate: '2020-01-01T00:00:00Z' }),
      makeRelease({ id: 'a', title: 'Second', releaseDate: '2023-01-01T00:00:00Z' }),
    ]);
    assert.equal(sorted.length, 1);
    assert.equal(sorted[0].title, 'First');
  });

  test('releases without a date sort last within their group', () => {
    const sorted = sortArtistReleases([
      makeRelease({ id: 'nodate', releaseDate: undefined }),
      makeRelease({ id: 'dated', releaseDate: '2020-01-01T00:00:00Z' }),
    ]);
    assert.deepEqual(
      sorted.map((r) => r.id),
      ['dated', 'nodate'],
    );
  });
});

function makeLookupTrack(overrides: Partial<ItunesSongResult> = {}): ItunesSongResult {
  return {
    wrapperType: 'track',
    kind: 'song',
    artistId: 123,
    trackId: 456,
    artistName: 'The Weeknd',
    trackName: 'Blinding Lights',
    collectionName: 'After Hours',
    previewUrl: 'https://example.com/preview.m4a',
    artworkUrl100: 'https://example.com/art/100x100bb.jpg',
    releaseDate: '2020-03-20T07:00:00Z',
    trackTimeMillis: 203000,
    primaryGenreName: 'R&B/Soul',
    ...overrides,
  };
}

describe('mapItunesLookupTrack', () => {
  test('maps a full lookup track to a playable song row', () => {
    assert.deepEqual(mapItunesLookupTrack(makeLookupTrack()), {
      id: '456',
      title: 'Blinding Lights',
      artist: 'The Weeknd',
      album: 'After Hours',
      artwork: 'https://example.com/art/600x600bb.jpg',
      preview: 'https://example.com/preview.m4a',
      duration: '3:23',
      durationSec: 203,
      year: '2020',
      genre: 'R&B/Soul',
      type: 'song',
    });
  });

  test('missing names degrade without crashing', () => {
    const row = mapItunesLookupTrack(
      makeLookupTrack({
        trackName: undefined as unknown as string,
        artistName: undefined as unknown as string,
        collectionName: undefined as unknown as string,
      }),
    );
    assert.equal(row.title, '');
    assert.equal(row.artist, '');
    assert.equal(row.album, '');
    assert.equal(row.type, 'song');
  });
});

function makeLookupCollection(overrides: Partial<ItunesAlbumResult> = {}): ItunesAlbumResult {
  return {
    wrapperType: 'collection',
    artistId: 123,
    artistName: 'The Weeknd',
    collectionId: 789,
    collectionName: 'After Hours',
    artworkUrl100: 'https://example.com/art/100x100bb.jpg',
    releaseDate: '2020-03-20T07:00:00Z',
    primaryGenreName: 'R&B/Soul',
    trackCount: 14,
    ...overrides,
  };
}

describe('mapItunesLookupCollection', () => {
  test('maps a full lookup collection to a release', () => {
    assert.deepEqual(mapItunesLookupCollection(makeLookupCollection()), {
      id: '789',
      title: 'After Hours',
      artwork: 'https://example.com/art/600x600bb.jpg',
      releaseDate: '2020-03-20T07:00:00Z',
      year: '2020',
      genre: 'R&B/Soul',
      kind: 'album',
      trackCount: 14,
    });
  });

  test('classifies singles and EPs from the collection name', () => {
    assert.equal(
      mapItunesLookupCollection(makeLookupCollection({ collectionName: 'Blinding Lights - Single' }))
        .kind,
      'single',
    );
    assert.equal(
      mapItunesLookupCollection(
        makeLookupCollection({ collectionName: 'After Hours - EP', trackCount: 5 }),
      ).kind,
      'ep',
    );
  });

  test('missing fields degrade without crashing', () => {
    const release = mapItunesLookupCollection(
      makeLookupCollection({
        collectionName: undefined as unknown as string,
        artworkUrl100: undefined,
        releaseDate: undefined,
        primaryGenreName: undefined,
        trackCount: undefined,
      }),
    );
    assert.equal(release.title, '');
    assert.equal(release.artwork, undefined);
    assert.equal(release.year, '');
    assert.equal(release.genre, '');
    assert.equal(release.kind, 'album');
  });
});
