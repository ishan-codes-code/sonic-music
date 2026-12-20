// --------------------------------------------------------------------------
// Tests for shouldReleaseSeekHold: the seek bar holds the released value
// after a seek until the 1s polled position lands within tolerance of the
// target, or the 1500ms timeout fires — whichever comes first.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/playback/utils/seekHold.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldReleaseSeekHold } from './seekHold';

describe('shouldReleaseSeekHold', () => {
  test('releases when the polled position is within tolerance', () => {
    assert.equal(
      shouldReleaseSeekHold({ target: 100, position: 101.4, timedOut: false }),
      true,
    );
    assert.equal(
      shouldReleaseSeekHold({ target: 100, position: 98.6, timedOut: false }),
      true,
    );
    assert.equal(
      shouldReleaseSeekHold({ target: 100, position: 100, timedOut: false }),
      true,
    );
  });

  test('holds while the poll still reports the pre-seek position', () => {
    assert.equal(
      shouldReleaseSeekHold({ target: 100, position: 12, timedOut: false }),
      false,
    );
    assert.equal(
      shouldReleaseSeekHold({ target: 100, position: 103, timedOut: false }),
      false,
    );
  });

  test('timeout releases regardless of the polled position', () => {
    assert.equal(
      shouldReleaseSeekHold({ target: 100, position: 12, timedOut: true }),
      true,
    );
  });

  test('no held target never releases (nothing to hold)', () => {
    assert.equal(
      shouldReleaseSeekHold({ target: null, position: 100, timedOut: false }),
      false,
    );
    assert.equal(
      shouldReleaseSeekHold({ target: null, position: 100, timedOut: true }),
      false,
    );
  });
});
