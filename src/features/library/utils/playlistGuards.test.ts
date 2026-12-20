// --------------------------------------------------------------------------
// Tests for the playlist delete guard: Favorites (by id or system flag) can
// never be deleted; everything else can.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/library/utils/playlistGuards.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { canDeletePlaylist } from './playlistGuards';

const FAVORITES_ID = 'fav-playlist-id';

describe('canDeletePlaylist', () => {
  test('false for the system playlist even without an id match', () => {
    assert.equal(
      canDeletePlaylist({ id: 'other-id', isSystem: true }, FAVORITES_ID),
      false,
    );
  });

  test('false for the favorites id even without the system flag', () => {
    assert.equal(
      canDeletePlaylist({ id: FAVORITES_ID, isSystem: false }, FAVORITES_ID),
      false,
    );
    assert.equal(
      canDeletePlaylist({ id: FAVORITES_ID }, FAVORITES_ID),
      false,
    );
  });

  test('true for ordinary playlists', () => {
    assert.equal(
      canDeletePlaylist({ id: 'my-mix', isSystem: false }, FAVORITES_ID),
      true,
    );
    assert.equal(
      canDeletePlaylist({ id: 'my-mix' }, FAVORITES_ID),
      true,
    );
  });

  test('true for ordinary playlists when the favorites id is unknown', () => {
    assert.equal(canDeletePlaylist({ id: 'my-mix' }, null), true);
    assert.equal(canDeletePlaylist({ id: 'my-mix' }, undefined), true);
  });

  test('false for nullish playlists', () => {
    assert.equal(canDeletePlaylist(null, FAVORITES_ID), false);
    assert.equal(canDeletePlaylist(undefined, FAVORITES_ID), false);
  });
});
