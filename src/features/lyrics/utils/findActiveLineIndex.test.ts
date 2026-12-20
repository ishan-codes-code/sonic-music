// --------------------------------------------------------------------------
// Tests for findActiveLineIndex: the exact line picker the synced view runs.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/lyrics/utils/findActiveLineIndex.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { findActiveLineIndex } from './findActiveLineIndex';
import type { SyncedLine } from '../types';

const lines = (times: number[]): SyncedLine[] =>
  times.map((t, i) => ({ t, text: `line ${i}` }));

describe('findActiveLineIndex', () => {
  test('normal: the last started line is active', () => {
    const ls = lines([0, 2000, 4000, 6000]);
    assert.equal(findActiveLineIndex(ls, 0, 0), 0);
    assert.equal(findActiveLineIndex(ls, 1999, 0), 0);
    assert.equal(findActiveLineIndex(ls, 2000, 0), 1);
    assert.equal(findActiveLineIndex(ls, 5500, 0), 2);
  });

  test('before the first line returns -1', () => {
    const ls = lines([2000, 4000]);
    assert.equal(findActiveLineIndex(ls, 0, 0), -1);
    assert.equal(findActiveLineIndex(ls, 1999, 0), -1);
  });

  test('after the last line keeps the last line active', () => {
    const ls = lines([0, 2000]);
    assert.equal(findActiveLineIndex(ls, 2000, 0), 1);
    assert.equal(findActiveLineIndex(ls, 120000, 0), 1);
  });

  test('empty lines return -1', () => {
    assert.equal(findActiveLineIndex([], 5000, 0), -1);
    assert.equal(findActiveLineIndex([], 5000, 200), -1);
  });

  test('equal timestamps: the later line wins', () => {
    const ls = lines([1000, 1000, 1000, 3000]);
    assert.equal(findActiveLineIndex(ls, 1000, 0), 2);
    assert.equal(findActiveLineIndex(ls, 2500, 0), 2);
    assert.equal(findActiveLineIndex(ls, 3000, 0), 3);
  });

  test('lead highlights the upcoming line early', () => {
    const ls = lines([0, 5000]);
    assert.equal(findActiveLineIndex(ls, 4700, 200), 0);
    assert.equal(findActiveLineIndex(ls, 4800, 200), 1);
    assert.equal(findActiveLineIndex(ls, 4800, 0), 0);
  });
});
