// --------------------------------------------------------------------------
// Tests for getActiveQuery: live input gates the debounced value so a
// cleared input never shows stale results.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/search/utils/activeQuery.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getActiveQuery } from './activeQuery';

describe('getActiveQuery', () => {
  test('non-empty input uses the debounced value (debounce unchanged)', () => {
    assert.equal(getActiveQuery('ab', 'abc'), 'abc');
    assert.equal(getActiveQuery('abc', 'abc'), 'abc');
  });

  test('cleared input resolves to empty even with a stale debounced value', () => {
    assert.equal(getActiveQuery('', 'abc'), '');
  });

  test('whitespace-only input resolves to empty', () => {
    assert.equal(getActiveQuery('   ', 'abc'), '');
  });
});
