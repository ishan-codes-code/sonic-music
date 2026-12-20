// --------------------------------------------------------------------------
// Tests for the pure playlist-detail share decision the collection hook runs.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/collections/utils/playlistShareAction.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  playlistShareAction,
  type PlaylistShareInput,
} from './playlistShareAction';

const base: PlaylistShareInput = {
  isOwner: true,
  isPublic: false,
  shareId: null,
  trackCount: 3,
};

describe('playlistShareAction', () => {
  test('zero songs guard before anything (owner or not)', () => {
    assert.deepEqual(
      playlistShareAction({ ...base, trackCount: 0 }),
      { kind: 'empty' },
    );
    assert.deepEqual(
      playlistShareAction({
        ...base,
        isOwner: false,
        isPublic: true,
        shareId: 'Ab3dEf7hJ2',
        trackCount: 0,
      }),
      { kind: 'empty' },
    );
  });

  test('public + shareId opens the sheet (owner or reshare)', () => {
    assert.deepEqual(
      playlistShareAction({
        ...base,
        isPublic: true,
        shareId: 'Ab3dEf7hJ2',
      }),
      { kind: 'sheet', shareId: 'Ab3dEf7hJ2' },
    );
    assert.deepEqual(
      playlistShareAction({
        ...base,
        isOwner: false,
        isPublic: true,
        shareId: 'Ab3dEf7hJ2',
      }),
      { kind: 'sheet', shareId: 'Ab3dEf7hJ2' },
    );
  });

  test('owner + private (or stale id) confirms publishing', () => {
    assert.deepEqual(playlistShareAction(base), { kind: 'dialog' });
    assert.deepEqual(
      playlistShareAction({ ...base, isPublic: true, shareId: null }),
      { kind: 'dialog' },
    );
  });

  test('non-owner + nothing public keeps the legacy toast', () => {
    assert.deepEqual(
      playlistShareAction({ ...base, isOwner: false }),
      { kind: 'unavailable' },
    );
    assert.deepEqual(
      playlistShareAction({
        ...base,
        isOwner: false,
        isPublic: true,
        shareId: null,
      }),
      { kind: 'unavailable' },
    );
  });
});
