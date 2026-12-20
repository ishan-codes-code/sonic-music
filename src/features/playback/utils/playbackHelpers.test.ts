// --------------------------------------------------------------------------
// Tests for the playback-track choke point: the default media id (song id)
// and the manual-pick mediaId override that keeps a Play Next / Add to Queue
// copy out of the playlist copy's trackMap entry.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/playback/utils/playbackHelpers.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlaybackTrack } from './playbackHelpers';
import type { Song } from '../types';

const song = (overrides?: Partial<Song>): Song => ({
  id: 'song-1',
  trackName: 'Track',
  duration: 180,
  image: 'https://img.example/cover.jpg',
  youtubeId: 'dQw4w9WgXcQ',
  artists: [{ id: 'artist-1', name: 'Artist' }],
  createdAt: new Date(0),
  streamUrl: 'https://cdn.example/track.m3u8',
  ...overrides,
});

describe('createPlaybackTrack', () => {
  test('keeps the song id as the media id by default', async () => {
    const track = await createPlaybackTrack(song(), 'token');
    assert.equal(track.mediaId, 'song-1');
    assert.equal(track.source, undefined);
  });

  test('manual picks take the caller-issued unique media id', async () => {
    const track = await createPlaybackTrack(song(), 'token', {
      isManualAdd: true,
      source: 'playNext',
      mediaId: 'song-1::manual-1',
    });
    assert.equal(track.mediaId, 'song-1::manual-1');
    assert.equal(track.source, 'playNext');
    assert.equal(track.song.id, 'song-1');
  });

  test('still throws on a missing id or an unplayable URL', async () => {
    await assert.rejects(
      createPlaybackTrack(song({ id: '' }), 'token'),
      /missing id/,
    );
    await assert.rejects(
      createPlaybackTrack(song({ streamUrl: '' }), 'token'),
      /no playable stream URL/,
    );
  });
});
