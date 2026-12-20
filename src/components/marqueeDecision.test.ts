// --------------------------------------------------------------------------
// Tests for the marquee overflow decision: scroll only when the measured
// single-line width exceeds the laid-out container, never under reduce
// motion, with a 1px tolerance for sub-pixel rounding.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/components/marqueeDecision.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getMarqueeMaskColors, shouldMarquee } from './marqueeDecision';

describe('shouldMarquee', () => {
  test('false when the text fits inside the container', () => {
    assert.equal(shouldMarquee(300, 250, false), false);
  });

  test('true when the text overflows the container', () => {
    assert.equal(shouldMarquee(300, 450, false), true);
  });

  test('false within the 1px rounding tolerance', () => {
    assert.equal(shouldMarquee(300, 300, false), false);
    assert.equal(shouldMarquee(300, 301, false), false);
    assert.equal(shouldMarquee(300, 301.5, false), true);
  });

  test('false before the container has laid out', () => {
    assert.equal(shouldMarquee(0, 450, false), false);
  });

  test('false under reduce motion even when overflowing', () => {
    assert.equal(shouldMarquee(300, 450, true), false);
  });
});

describe('getMarqueeMaskColors', () => {
  test('scrolling fades both edges', () => {
    assert.deepEqual(getMarqueeMaskColors(true), [
      'transparent',
      'black',
      'black',
      'transparent',
    ]);
  });

  test('at rest the left edge is fully opaque, right edge still fades', () => {
    assert.deepEqual(getMarqueeMaskColors(false), [
      'black',
      'black',
      'black',
      'transparent',
    ]);
  });
});
