// --------------------------------------------------------------------------
// Tests for the Library layout rules: only the exact stored strings are
// valid; everything else (missing, malformed, unknown) is the default.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   NODE_PATH=<repo>/node_modules node --test /tmp/sonic-test-build/src/features/library/utils/libraryLayout.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LIBRARY_LAYOUT,
  parseLibraryLayout,
  toggleLibraryLayout,
} from './libraryLayout';

describe('parseLibraryLayout', () => {
  test('defaults to grid', () => {
    assert.equal(DEFAULT_LIBRARY_LAYOUT, 'grid');
  });

  test('parses the stored values', () => {
    assert.equal(parseLibraryLayout('grid'), 'grid');
    assert.equal(parseLibraryLayout('list'), 'list');
  });

  test('tolerates surrounding whitespace', () => {
    assert.equal(parseLibraryLayout(' list '), 'list');
    assert.equal(parseLibraryLayout('\tgrid\n'), 'grid');
  });

  test('missing values resolve to grid', () => {
    assert.equal(parseLibraryLayout(null), 'grid');
    assert.equal(parseLibraryLayout(undefined), 'grid');
    assert.equal(parseLibraryLayout(''), 'grid');
  });

  test('invalid values resolve to grid', () => {
    assert.equal(parseLibraryLayout('LIST'), 'grid');
    assert.equal(parseLibraryLayout('masonry'), 'grid');
    assert.equal(parseLibraryLayout('0'), 'grid');
    assert.equal(parseLibraryLayout('{"layout":"list"}'), 'grid');
  });
});

describe('toggleLibraryLayout', () => {
  test('flips grid to list and back', () => {
    assert.equal(toggleLibraryLayout('grid'), 'list');
    assert.equal(toggleLibraryLayout('list'), 'grid');
  });
});
