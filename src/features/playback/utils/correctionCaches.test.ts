// --------------------------------------------------------------------------
// Tests for invalidateFixedSongCaches: the exact key prefixes dropped after
// a correction, observed through a recording fake client.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/playback/utils/correctionCaches.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { invalidateFixedSongCaches } from './correctionCaches';

describe('invalidateFixedSongCaches', () => {
  test('invalidates the song-DTO keys and nothing else', () => {
    const seen: string[][] = [];
    invalidateFixedSongCaches({
      invalidateQueries: (args) => void seen.push(args.queryKey),
    });
    assert.deepEqual(seen, [
      ['collection'],
      ['playlistSongs'],
      ['listening-history'],
      ['lyrics'],
    ]);
  });
});
