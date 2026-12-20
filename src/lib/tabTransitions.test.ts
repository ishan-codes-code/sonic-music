// --------------------------------------------------------------------------
// Tests for the bottom-tab transition math: scene progress (-1/0/1) maps to
// the opacity/translate stops the Animated interpolators read, and the tab
// bar derives the active tab from navigator state (not the pathname).
//
// The navigation wiring itself (tabPress emit, navigate, gorhom props)
// cannot be unit-tested here — there is no navigator in node.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/lib/tabTransitions.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getActiveTabName,
  getDetailPushStyle,
  getTabSwitchStyle,
} from './tabTransitions';

describe('getTabSwitchStyle', () => {
  test('focused scene is fully visible with no offset', () => {
    assert.deepEqual(getTabSwitchStyle(0), { opacity: 1, translateY: 0 });
  });

  test('off-screen scenes are transparent and risen 8px on both sides', () => {
    assert.deepEqual(getTabSwitchStyle(-1), { opacity: 0, translateY: 8 });
    assert.deepEqual(getTabSwitchStyle(1), { opacity: 0, translateY: 8 });
  });

  test('midpoints interpolate linearly', () => {
    assert.deepEqual(getTabSwitchStyle(-0.5), { opacity: 0.5, translateY: 4 });
    assert.deepEqual(getTabSwitchStyle(0.5), { opacity: 0.5, translateY: 4 });
  });

  test('progress beyond the range clamps', () => {
    assert.deepEqual(getTabSwitchStyle(-2), { opacity: 0, translateY: 8 });
    assert.deepEqual(getTabSwitchStyle(2), { opacity: 0, translateY: 8 });
  });
});

describe('getDetailPushStyle', () => {
  const width = 400;

  test('focused scene is fully visible with no offset', () => {
    assert.deepEqual(getDetailPushStyle(0, width), { opacity: 1, translateX: 0 });
  });

  test('off-screen scenes sit one width right with a light fade, both sides', () => {
    assert.deepEqual(getDetailPushStyle(-1, width), { opacity: 0.4, translateX: 400 });
    assert.deepEqual(getDetailPushStyle(1, width), { opacity: 0.4, translateX: 400 });
  });

  test('midpoints interpolate linearly', () => {
    assert.deepEqual(getDetailPushStyle(-0.5, width), { opacity: 0.7, translateX: 200 });
    assert.deepEqual(getDetailPushStyle(0.5, width), { opacity: 0.7, translateX: 200 });
  });

  test('progress beyond the range clamps', () => {
    assert.deepEqual(getDetailPushStyle(-2, width), { opacity: 0.4, translateX: 400 });
    assert.deepEqual(getDetailPushStyle(2, width), { opacity: 0.4, translateX: 400 });
  });
});

describe('getActiveTabName', () => {
  const routes = [{ name: 'home' }, { name: 'search' }, { name: 'collections/[id]' }];

  test('returns the focused route name', () => {
    assert.equal(getActiveTabName({ index: 1, routes }), 'search');
  });

  test('returns hidden-screen names untouched (no tab matches)', () => {
    assert.equal(getActiveTabName({ index: 2, routes }), 'collections/[id]');
  });

  test('out-of-range index yields undefined', () => {
    assert.equal(getActiveTabName({ index: 9, routes }), undefined);
  });
});
