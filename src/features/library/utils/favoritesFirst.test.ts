// --------------------------------------------------------------------------
// Tests for the pure Favorites-first ordering the Library list runs.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/library/utils/favoritesFirst.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isFavoritesPlaylist,
  orderFavoritesFirst,
} from './favoritesFirst';

const pl = (id: string, isSystem = false) => ({ id, isSystem });

describe('isFavoritesPlaylist', () => {
  test('matches the user favorites id', () => {
    assert.equal(isFavoritesPlaylist(pl('fav'), 'fav'), true);
    assert.equal(isFavoritesPlaylist(pl('other'), 'fav'), false);
  });

  test('matches the system flag without an id match', () => {
    assert.equal(isFavoritesPlaylist(pl('sys', true), 'fav'), true);
    assert.equal(isFavoritesPlaylist(pl('sys', true), undefined), true);
  });

  test('rejects nulls and blanks', () => {
    assert.equal(isFavoritesPlaylist(null, 'fav'), false);
    assert.equal(isFavoritesPlaylist(undefined, 'fav'), false);
    assert.equal(isFavoritesPlaylist(pl('fav'), ''), false);
    assert.equal(isFavoritesPlaylist(pl('other'), null), false);
  });
});

describe('orderFavoritesFirst', () => {
  test('moves favorites first, keeps the rest in order', () => {
    const input = [pl('a'), pl('fav'), pl('b'), pl('c')];
    assert.deepEqual(
      orderFavoritesFirst(input, 'fav').map((p) => p.id),
      ['fav', 'a', 'b', 'c'],
    );
    // Input untouched.
    assert.deepEqual(
      input.map((p) => p.id),
      ['a', 'fav', 'b', 'c'],
    );
  });

  test('a system playlist without an id match still leads', () => {
    const input = [pl('a'), pl('sys', true), pl('b')];
    assert.deepEqual(
      orderFavoritesFirst(input, 'missing').map((p) => p.id),
      ['sys', 'a', 'b'],
    );
  });

  test('no match returns the input order in a new array', () => {
    const input = [pl('a'), pl('b')];
    const ordered = orderFavoritesFirst(input, 'fav');
    assert.deepEqual(
      ordered.map((p) => p.id),
      ['a', 'b'],
    );
    assert.ok(ordered !== input);
  });

  test('empty input returns empty', () => {
    assert.deepEqual(orderFavoritesFirst([], 'fav'), []);
  });
});
