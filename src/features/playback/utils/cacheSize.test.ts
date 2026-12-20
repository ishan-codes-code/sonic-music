// --------------------------------------------------------------------------
// Tests for the cache-size rules (parse/defaulting and labels).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/playback/utils/cacheSize.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CACHE_SIZE_OPTIONS,
  DEFAULT_CACHE_SIZE_BYTES,
  formatCacheSize,
  parseCacheSizeBytes,
} from './cacheSize';

const MB = 1024 * 1024;
const GB = 1024 * MB;

describe('parseCacheSizeBytes', () => {
  test('default is the 200 MB option', () => {
    assert.equal(DEFAULT_CACHE_SIZE_BYTES, 200 * MB);
  });

  test('every picker option round-trips', () => {
    for (const option of CACHE_SIZE_OPTIONS) {
      assert.equal(parseCacheSizeBytes(String(option)), option);
    }
  });

  test('missing values resolve to the default', () => {
    assert.equal(parseCacheSizeBytes(null), DEFAULT_CACHE_SIZE_BYTES);
    assert.equal(parseCacheSizeBytes(undefined), DEFAULT_CACHE_SIZE_BYTES);
    assert.equal(parseCacheSizeBytes(''), DEFAULT_CACHE_SIZE_BYTES);
    assert.equal(parseCacheSizeBytes('   '), DEFAULT_CACHE_SIZE_BYTES);
  });

  test('surrounding whitespace is tolerated', () => {
    assert.equal(parseCacheSizeBytes(`  ${500 * MB} `), 500 * MB);
  });

  test('malformed values resolve to the default', () => {
    for (const raw of ['garbage', '200MB', '12.5', 'NaN', 'Infinity']) {
      assert.equal(parseCacheSizeBytes(raw), DEFAULT_CACHE_SIZE_BYTES, raw);
    }
  });

  test('off-list numbers resolve to the default', () => {
    for (const raw of ['0', '-100', '999', String(300 * MB), String(3 * GB)]) {
      assert.equal(parseCacheSizeBytes(raw), DEFAULT_CACHE_SIZE_BYTES, raw);
    }
  });
});

describe('formatCacheSize', () => {
  test('labels every picker option', () => {
    assert.equal(formatCacheSize(200 * MB), '200 MB');
    assert.equal(formatCacheSize(500 * MB), '500 MB');
    assert.equal(formatCacheSize(1 * GB), '1 GB');
    assert.equal(formatCacheSize(2 * GB), '2 GB');
  });
});

