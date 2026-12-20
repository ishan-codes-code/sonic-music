// --------------------------------------------------------------------------
// Tests for the playlist form limits: the counter appears only near the cap.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/library/utils/playlistFormLimits.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAR_COUNTER_LEAD,
  PLAYLIST_DESCRIPTION_MAX_LENGTH,
  PLAYLIST_NAME_MAX_LENGTH,
  getCharCounterText,
} from './playlistFormLimits';

describe('playlist form limits', () => {
  test('backend caps are 150 for names, 255 for descriptions', () => {
    assert.equal(PLAYLIST_NAME_MAX_LENGTH, 150);
    assert.equal(PLAYLIST_DESCRIPTION_MAX_LENGTH, 255);
    assert.equal(CHAR_COUNTER_LEAD, 20);
  });
});

describe('getCharCounterText', () => {
  test('hidden well below the cap', () => {
    assert.equal(getCharCounterText(0, 150), null);
    assert.equal(getCharCounterText(100, 150), null);
    assert.equal(getCharCounterText(129, 150), null);
  });

  test('appears within 20 of the cap, inclusive', () => {
    assert.equal(getCharCounterText(130, 150), '130/150');
    assert.equal(getCharCounterText(149, 150), '149/150');
    assert.equal(getCharCounterText(150, 150), '150/150');
  });

  test('works for the description cap', () => {
    assert.equal(getCharCounterText(200, 255), null);
    assert.equal(getCharCounterText(235, 255), '235/255');
  });

  test('garbage never throws and hides the counter', () => {
    assert.equal(getCharCounterText(-5, 150), null);
    assert.equal(getCharCounterText(NaN, 150), null);
    assert.equal(getCharCounterText(140, 0), null);
    assert.equal(getCharCounterText(140, -10), null);
    assert.equal(getCharCounterText(140, NaN), null);
  });
});
