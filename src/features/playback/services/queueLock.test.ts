// --------------------------------------------------------------------------
// Tests for the module-level play-op counter (services/queueLock.ts).
//
// The counter is shared by every usePlayer() caller: play()/playPlaylist()/
// stop() bump it via nextPlayOpId(); playNext()/addToQueue() read it via
// currentPlayOpId(). These tests pin the cross-instance contract: a newer
// bump from ANY caller invalidates an older op's isCurrent() check.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   NODE_PATH=<repo>/node_modules node --test /tmp/sonic-test-build/src/features/playback/services/queueLock.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { currentPlayOpId, nextPlayOpId } from './queueLock';

describe('play-op counter', () => {
  test('bumps monotonically and reads back the latest id', () => {
    const a = nextPlayOpId();
    assert.equal(currentPlayOpId(), a);
    const b = nextPlayOpId();
    assert.equal(b, a + 1);
    assert.equal(currentPlayOpId(), b);
  });

  test('a bump from another caller invalidates an older op', () => {
    // Slow play() in component X captures its id and checks isCurrent later.
    const slowOp = nextPlayOpId();
    const isCurrent = () => currentPlayOpId() === slowOp;
    assert.equal(isCurrent(), true);

    // A newer play() from component Y bumps the shared counter.
    nextPlayOpId();
    assert.equal(isCurrent(), false);
  });

  test('stop() invalidates in-flight ops the same way', () => {
    const playlistOp = nextPlayOpId();
    const isCurrent = () => currentPlayOpId() === playlistOp;
    assert.equal(isCurrent(), true);

    // stop() bumps without keeping the id.
    nextPlayOpId();
    assert.equal(isCurrent(), false);
  });
});
