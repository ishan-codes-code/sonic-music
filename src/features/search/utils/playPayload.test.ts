// --------------------------------------------------------------------------
// Tests for the /song/play payload builders: durationToSeconds resolves a
// search row to whole seconds (exact durationSec first, "m:ss" fallback),
// and buildPlayPayload picks the externalId vs youtubeId variant by source.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/search/utils/playPayload.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlayPayload, durationToSeconds } from './playPayload';
import type { CleanedSearchResult } from '../types';

function makeRow(overrides: Partial<CleanedSearchResult> = {}): CleanedSearchResult {
  return {
    id: '12345',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    album: 'After Hours',
    artwork: 'https://example.com/art.jpg',
    preview: '',
    duration: '3:20',
    year: '2020',
    genre: 'Pop',
    type: 'song',
    ...overrides,
  };
}

describe('durationToSeconds', () => {
  test('prefers the exact numeric durationSec', () => {
    assert.equal(durationToSeconds(makeRow({ durationSec: 185, duration: '3:45' })), 185);
  });

  test('ignores a non-positive or non-finite durationSec and parses the string', () => {
    assert.equal(durationToSeconds(makeRow({ durationSec: 0, duration: '3:45' })), 225);
    assert.equal(durationToSeconds(makeRow({ durationSec: -5, duration: '1:00' })), 60);
    assert.equal(durationToSeconds(makeRow({ durationSec: NaN, duration: '1:00' })), 60);
    assert.equal(
      durationToSeconds(makeRow({ durationSec: Infinity, duration: '1:00' })),
      60,
    );
  });

  test('"3:45" -> 225 (never the parseInt minutes-only 3)', () => {
    assert.equal(durationToSeconds(makeRow({ duration: '3:45' })), 225);
  });

  test('"1:02:03" -> 3723', () => {
    assert.equal(durationToSeconds(makeRow({ duration: '1:02:03' })), 3723);
  });

  test('garbage durations -> undefined', () => {
    for (const duration of [
      '',
      'abc',
      '3',
      '3:45:12:7',
      '3:xx',
      'x:45',
      '3:',
      ':45',
      '-1:00',
      '3:45.5',
      '0:00',
    ]) {
      assert.equal(durationToSeconds(makeRow({ duration })), undefined, duration);
    }
  });

  test('never returns NaN', () => {
    for (const duration of ['3:45', 'garbage', '', '1:2:3:4']) {
      const result = durationToSeconds(makeRow({ duration }));
      assert.ok(result === undefined || !Number.isNaN(result), duration);
    }
    const nanSec = durationToSeconds(makeRow({ durationSec: NaN, duration: 'zzz' }));
    assert.equal(nanSec, undefined);
  });
});

describe('buildPlayPayload', () => {
  test('iTunes row (no source) -> externalId present, no youtubeId', () => {
    const payload = buildPlayPayload(
      makeRow({ id: '12345', durationSec: 200, duration: '3:20' }),
    );

    assert.equal(payload.trackName, 'Blinding Lights');
    assert.equal(payload.artistName, 'The Weeknd');
    assert.equal(payload.image, 'https://example.com/art.jpg');
    assert.equal(payload.duration, 200);
    assert.equal(payload.albumName, 'After Hours');
    assert.equal('externalId' in payload && payload.externalId, '12345');
    assert.ok(!('youtubeId' in payload));
  });

  test('explicit itunes source takes the externalId path', () => {
    const payload = buildPlayPayload(makeRow({ source: 'itunes' }));

    assert.equal('externalId' in payload && payload.externalId, '12345');
    assert.ok(!('youtubeId' in payload));
  });

  test('ytm row -> youtubeId present, no externalId', () => {
    const payload = buildPlayPayload(
      makeRow({
        id: 'dQw4w9WgXcQ',
        source: 'ytm',
        youtubeId: 'dQw4w9WgXcQ',
        durationSec: 212,
        duration: '3:32',
      }),
    );

    assert.equal(payload.trackName, 'Blinding Lights');
    assert.equal(payload.duration, 212);
    assert.equal(payload.albumName, 'After Hours');
    assert.equal('youtubeId' in payload && payload.youtubeId, 'dQw4w9WgXcQ');
    assert.ok(!('externalId' in payload));
  });

  test('album is omitted when empty', () => {
    const payload = buildPlayPayload(makeRow({ album: '' }));

    assert.equal(payload.albumName, undefined);
  });

  test('recents-style row with only the string duration sends parsed seconds', () => {
    const { durationSec: _dropped, ...rowWithoutSec } = makeRow({ duration: '4:20' });
    assert.ok(!('durationSec' in rowWithoutSec));

    const payload = buildPlayPayload(rowWithoutSec);

    assert.equal(payload.duration, 260);
  });
});
