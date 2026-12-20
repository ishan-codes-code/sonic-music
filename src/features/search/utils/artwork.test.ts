// --------------------------------------------------------------------------
// Tests for getListArtworkUrl: YTM param rewrites, iTunes downscales only
// when larger than needed, everything else passes through.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/search/utils/artwork.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getListArtworkUrl } from './artwork';

describe('getListArtworkUrl', () => {
  test('rewrites YTM =w-h params to the list size', () => {
    assert.equal(
      getListArtworkUrl('https://lh3.example.com/img=w540-h540-l90-rj'),
      'https://lh3.example.com/img=w192-h192-l90-rj',
    );
  });

  test('honors a custom size', () => {
    assert.equal(
      getListArtworkUrl('https://lh3.example.com/img=w540-h540', 96),
      'https://lh3.example.com/img=w96-h96',
    );
  });

  test('downscales oversized iTunes artwork', () => {
    assert.equal(
      getListArtworkUrl('https://is1-ssl.mzstatic.com/image/600x600bb.jpg'),
      'https://is1-ssl.mzstatic.com/image/192x192bb.jpg',
    );
  });

  test('leaves iTunes artwork at or below the needed size alone', () => {
    assert.equal(
      getListArtworkUrl('https://is1-ssl.mzstatic.com/image/100x100bb.jpg'),
      'https://is1-ssl.mzstatic.com/image/100x100bb.jpg',
    );
  });

  test('leaves other urls unchanged', () => {
    assert.equal(
      getListArtworkUrl('https://i.ytimg.com/vi/abc123/hqdefault.jpg'),
      'https://i.ytimg.com/vi/abc123/hqdefault.jpg',
    );
    assert.equal(
      getListArtworkUrl('https://example.com/art.png'),
      'https://example.com/art.png',
    );
  });

  test('passes undefined and empty through', () => {
    assert.equal(getListArtworkUrl(undefined), undefined);
    assert.equal(getListArtworkUrl(''), undefined);
  });
});
