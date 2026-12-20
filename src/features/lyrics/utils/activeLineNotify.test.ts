// --------------------------------------------------------------------------
// Tests for shouldNotifyActiveLine (ActiveLineTracker reconcile decision).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   NODE_PATH=$PWD/node_modules node --test /tmp/sonic-test-build/src/features/lyrics/utils/activeLineNotify.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldNotifyActiveLine } from './activeLineNotify';

describe('shouldNotifyActiveLine', () => {
  test('normal advance past the settle window notifies', () => {
    assert.equal(
      shouldNotifyActiveLine({
        computedIndex: 3,
        heldIndex: 2,
        settleUntilMs: 1000,
        nowMs: 2000,
      }),
      true,
    );
  });

  test('same index as held never notifies (one onChange per change)', () => {
    assert.equal(
      shouldNotifyActiveLine({
        computedIndex: 3,
        heldIndex: 3,
        settleUntilMs: 1000,
        nowMs: 2000,
      }),
      false,
    );
  });

  test('song change: held reset to -1 notifies the new song first line', () => {
    // The new song computes index 0 while the container holds -1; even
    // when the computed index matches the PREVIOUS song's last index the
    // held value (-1) differs, so the container adopts it.
    assert.equal(
      shouldNotifyActiveLine({
        computedIndex: 0,
        heldIndex: -1,
        settleUntilMs: 0,
        nowMs: 2000,
      }),
      true,
    );
    assert.equal(
      shouldNotifyActiveLine({
        computedIndex: 3,
        heldIndex: -1,
        settleUntilMs: 0,
        nowMs: 2000,
      }),
      true,
    );
    // And after adoption, the same computed index is silent.
    assert.equal(
      shouldNotifyActiveLine({
        computedIndex: 3,
        heldIndex: 3,
        settleUntilMs: 0,
        nowMs: 3000,
      }),
      false,
    );
  });

  test('failed seek: optimistic held line heals to the computed line after settle', () => {
    // Tap optimistically held line 10; the seek failed, so the poll still
    // computes line 2. Once the settle window passes the tracker must
    // notify so the highlight returns to the real line.
    assert.equal(
      shouldNotifyActiveLine({
        computedIndex: 2,
        heldIndex: 10,
        settleUntilMs: 1000,
        nowMs: 2000,
      }),
      true,
    );
  });

  test('inside the settle window nothing notifies, even on a real difference', () => {
    assert.equal(
      shouldNotifyActiveLine({
        computedIndex: 2,
        heldIndex: 10,
        settleUntilMs: 5000,
        nowMs: 4000,
      }),
      false,
    );
    // Boundary: exactly at the end of the window, notify again.
    assert.equal(
      shouldNotifyActiveLine({
        computedIndex: 2,
        heldIndex: 10,
        settleUntilMs: 5000,
        nowMs: 5000,
      }),
      true,
    );
  });
});
