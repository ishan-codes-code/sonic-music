// --------------------------------------------------------------------------
// Tests for the GET /recommend query builder: the limit default and the
// anchor seed, which must ride along only when set.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/playback/api/recommendParams.test.js
//
// These files are never imported by app code, so Metro never bundles them.
//
// NOTE: this suite executes the EXACT builder getRecommendations sends, but
// not the Axios call itself — recommendationApi imports the shared apiClient
// (axios + SecureStore), which does not load under node:test. The wiring (one
// `params: buildRecommendParams(params)` call) is verified by reading
// `src/features/playback/api/recommendationApi.ts`.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRecommendParams,
  DEFAULT_RECOMMEND_LIMIT,
} from './recommendParams';

describe('buildRecommendParams', () => {
  test('defaults the limit and omits the seed when unset', () => {
    assert.equal(DEFAULT_RECOMMEND_LIMIT, 20);

    for (const params of [
      buildRecommendParams(),
      buildRecommendParams({}),
      buildRecommendParams({ limit: undefined, seedSongId: undefined }),
    ]) {
      assert.equal(params.limit, 20);
      assert.equal('seedSongId' in params, false);
    }
  });

  test('passes an explicit limit through', () => {
    assert.equal(buildRecommendParams({ limit: 5 }).limit, 5);
  });

  test('sends the anchor seed only when set', () => {
    const anchored = buildRecommendParams({
      limit: 10,
      seedSongId: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
    });
    assert.equal(anchored.limit, 10);
    assert.equal(
      anchored.seedSongId,
      '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
    );

    // An empty seed reads as unset: the key stays out of the query.
    const params = buildRecommendParams({ seedSongId: '' });
    assert.equal(params.limit, 20);
    assert.equal('seedSongId' in params, false);
  });
});
