// --------------------------------------------------------------------------
// Tests for buildResolvePayload: the radio /songs/play payload. The enriched
// branch identifies by externalId + trackKey and takes text/artwork/duration
// from the iTunes enrichment; the fallback branch identifies by trackKey.
// Both forward the recommendation's youtubeId hint.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/playback/utils/resolvePayload.test.js
//
// The standalone compile prints TS2307 errors for `@/`-aliased imports in
// files this module's type-only imports pull in. Same as the other suites:
// tsc still emits runnable JS, and the real type gate is the clean
// project-wide `npx tsc --noEmit`. These files are never imported by app
// code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildResolvePayload } from './resolvePayload';
import type { SmartQueueTrack } from '../types';
import type { RecommendationTrack } from '../api/recommendationApi';
import type { CleanedSearchResult } from '../../search/types';

function makeRec(overrides: Partial<RecommendationTrack> = {}): RecommendationTrack {
  return {
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    image: 'https://example.com/rec.jpg',
    duration: 201,
    trackKey: 'track-key-1',
    youtubeId: 'vid12345678',
    score: 0.9,
    ...overrides,
  };
}

function makeItunes(overrides: Partial<CleanedSearchResult> = {}): CleanedSearchResult {
  return {
    id: '1499378108',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    album: 'After Hours',
    artwork: 'https://example.com/itunes.jpg',
    preview: '',
    duration: '3:23',
    durationSec: 203,
    year: '2020',
    genre: 'Pop',
    type: 'song',
    ...overrides,
  };
}

function makeTrack(
  recommendation: RecommendationTrack,
  enrichedTrack: CleanedSearchResult | null,
): SmartQueueTrack {
  return {
    id: recommendation.trackKey,
    recommendation,
    status: 'resolving',
    song: null,
    enrichedTrack,
    jobId: null,
    mediaId: null,
  };
}

describe('buildResolvePayload', () => {
  test('enriched branch sends externalId + trackKey + youtubeId + albumName', () => {
    const payload = buildResolvePayload(makeTrack(makeRec(), makeItunes()));

    assert.equal(payload.trackName, 'Blinding Lights');
    assert.equal(payload.artistName, 'The Weeknd');
    assert.equal(payload.image, 'https://example.com/itunes.jpg');
    assert.equal(payload.duration, 203);
    assert.equal('externalId' in payload && payload.externalId, '1499378108');
    assert.equal('trackKey' in payload && payload.trackKey, 'track-key-1');
    assert.equal('youtubeId' in payload && payload.youtubeId, 'vid12345678');
    assert.equal(payload.albumName, 'After Hours');
  });

  test('enriched branch prefers the exact itunes durationSec over the string', () => {
    const payload = buildResolvePayload(
      makeTrack(makeRec(), makeItunes({ durationSec: 200, duration: '3:23' })),
    );

    assert.equal(payload.duration, 200);
  });

  test('enriched branch parses the string when durationSec is absent', () => {
    const { durationSec: _dropped, ...withoutSec } = makeItunes({ duration: '3:23' });
    const payload = buildResolvePayload(makeTrack(makeRec(), withoutSec));

    assert.equal(payload.duration, 203);
  });

  test('enriched branch keeps the image policy (itunes artwork, rec fallback)', () => {
    const withArtwork = buildResolvePayload(makeTrack(makeRec(), makeItunes()));
    assert.equal(withArtwork.image, 'https://example.com/itunes.jpg');

    const withoutArtwork = buildResolvePayload(
      makeTrack(makeRec(), makeItunes({ artwork: undefined })),
    );
    assert.equal(withoutArtwork.image, 'https://example.com/rec.jpg');
  });

  test('fallback branch sends trackKey + youtubeId with no externalId', () => {
    const payload = buildResolvePayload(makeTrack(makeRec(), null));

    assert.equal(payload.trackName, 'Blinding Lights');
    assert.equal(payload.artistName, 'The Weeknd');
    assert.equal(payload.image, 'https://example.com/rec.jpg');
    assert.equal(payload.duration, 201);
    assert.equal('trackKey' in payload && payload.trackKey, 'track-key-1');
    assert.equal('youtubeId' in payload && payload.youtubeId, 'vid12345678');
    assert.ok(!('externalId' in payload));
  });

  test('mismatched enrichment falls back to the trackKey branch', () => {
    const payload = buildResolvePayload(
      makeTrack(
        makeRec(),
        makeItunes({ title: 'Yellow Submarine', artist: 'The Beatles' }),
      ),
    );

    assert.ok(!('externalId' in payload));
    assert.equal(payload.trackName, 'Blinding Lights');
  });

  test('missing youtubeId hint sends no youtubeId', () => {
    const payload = buildResolvePayload(
      makeTrack(makeRec({ youtubeId: null }), null),
    );

    assert.equal(payload.youtubeId, undefined);
  });
});
