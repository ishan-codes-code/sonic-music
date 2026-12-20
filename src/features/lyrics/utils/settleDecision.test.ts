// --------------------------------------------------------------------------
// Tests for resolveSettleSnap: the reopen/layout/auto-scroll gating behind
// the synced list's snap-vs-glide settle. Reopening (becameVisible, or
// hasSettled reset while hidden) must snap so the list never glides from
// a stale line; steady advances glide; hidden/unlaid states never settle.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/lyrics/utils/settleDecision.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSettleSnap } from './settleDecision';

const base = {
  visible: true,
  autoScroll: true,
  activeIndex: 5,
  containerHeight: 600,
  becameVisible: false,
  hasSettled: true,
};

describe('resolveSettleSnap', () => {
  test('steady advance glides (no snap)', () => {
    assert.equal(resolveSettleSnap(base), false);
  });

  test('reopen snaps: becameVisible wins even if previously settled', () => {
    assert.equal(resolveSettleSnap({ ...base, becameVisible: true }), true);
  });

  test('reopen snaps: hasSettled reset while hidden', () => {
    assert.equal(resolveSettleSnap({ ...base, hasSettled: false }), true);
  });

  test('hidden never settles', () => {
    assert.equal(
      resolveSettleSnap({ ...base, visible: false, becameVisible: true }),
      null,
    );
  });

  test('not laid out yet never settles (settle waits for height)', () => {
    assert.equal(
      resolveSettleSnap({ ...base, containerHeight: 0, hasSettled: false }),
      null,
    );
  });

  test('manual-scroll pause and no-active-line never settle', () => {
    assert.equal(resolveSettleSnap({ ...base, autoScroll: false }), null);
    assert.equal(resolveSettleSnap({ ...base, activeIndex: -1 }), null);
  });
});
