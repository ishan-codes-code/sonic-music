// --------------------------------------------------------------------------
// Tests for the pure collection-control derivation the screen runs.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/collections/utils/collectionControlState.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveCollectionControlState,
  type CollectionControlInput,
} from './collectionControlState';

const base: CollectionControlInput = {
  collectionId: 'B',
  playlistMetaId: null,
  listMetaId: null,
  isInstalled: false,
  status: 'idle',
};

describe('deriveCollectionControlState', () => {
  test('nothing loaded: idle', () => {
    assert.equal(deriveCollectionControlState(base), 'idle');
    assert.equal(
      deriveCollectionControlState({ ...base, collectionId: undefined }),
      'idle',
    );
  });

  test('another collection installed + playing: idle for this one', () => {
    assert.equal(
      deriveCollectionControlState({
        ...base,
        listMetaId: 'A',
        isInstalled: true,
        status: 'playing',
      }),
      'idle',
    );
  });

  test('A loaded + B pending (meta published, not installed): pending even when status says playing', () => {
    // The wrong-queue window: startup published B's meta, A's still-loaded
    // queue emits 'playing'. B must stay busy, never Pause/Resume.
    assert.equal(
      deriveCollectionControlState({
        ...base,
        listMetaId: 'B',
        isInstalled: false,
        status: 'playing',
      }),
      'pending',
    );
    assert.equal(
      deriveCollectionControlState({
        ...base,
        playlistMetaId: 'B',
        isInstalled: false,
        status: 'paused',
      }),
      'pending',
    );
  });

  test('B installed: mirrors playback status', () => {
    const installed: CollectionControlInput = {
      ...base,
      listMetaId: 'B',
      isInstalled: true,
    };
    assert.equal(
      deriveCollectionControlState({ ...installed, status: 'playing' }),
      'playing',
    );
    assert.equal(
      deriveCollectionControlState({ ...installed, status: 'paused' }),
      'paused',
    );
    assert.equal(
      deriveCollectionControlState({ ...installed, status: 'loading' }),
      'loading',
    );
  });

  test('B installed but stopped/idle/error: idle (Play restarts)', () => {
    const installed: CollectionControlInput = {
      ...base,
      playlistMetaId: 'B',
      isInstalled: true,
    };
    assert.equal(
      deriveCollectionControlState({ ...installed, status: 'stopped' }),
      'idle',
    );
    assert.equal(
      deriveCollectionControlState({ ...installed, status: 'idle' }),
      'idle',
    );
    assert.equal(
      deriveCollectionControlState({ ...installed, status: 'error' }),
      'idle',
    );
  });
});
