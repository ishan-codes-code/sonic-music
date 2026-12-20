// --------------------------------------------------------------------------
// Tests for mapCorrectionResult: status + body -> CorrectionResult.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/playback/utils/correctionResult.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mapCorrectionResult } from './correctionResult';

describe('mapCorrectionResult', () => {
  test('200 maps to unchanged', () => {
    assert.deepEqual(mapCorrectionResult(200, { changed: false }), {
      kind: 'unchanged',
    });
  });

  test('201 maps to job with the jobId', () => {
    assert.deepEqual(
      mapCorrectionResult(201, { changed: true, type: 'job', jobId: 'abc123' }),
      { kind: 'job', jobId: 'abc123' },
    );
  });

  test('201 without a jobId throws', () => {
    assert.throws(() => mapCorrectionResult(201, { changed: true }));
    assert.throws(() => mapCorrectionResult(201, null));
  });

  test('400 maps to invalid with the backend message', () => {
    assert.deepEqual(
      mapCorrectionResult(400, {
        message: "That doesn't look like a YouTube link.",
      }),
      {
        kind: 'invalid',
        message: "That doesn't look like a YouTube link.",
      },
    );
  });

  test('400 without a message falls back to the contract message', () => {
    assert.deepEqual(mapCorrectionResult(400, {}), {
      kind: 'invalid',
      message: "That doesn't look like a YouTube link.",
    });
  });

  test('404 maps to notFound', () => {
    assert.deepEqual(mapCorrectionResult(404, { message: 'Song not found' }), {
      kind: 'notFound',
    });
  });

  test('409 maps to conflict with the existing song id and message', () => {
    assert.deepEqual(
      mapCorrectionResult(409, {
        message: 'Another song already uses this video.',
        existingSongId: 'song-1',
      }),
      {
        kind: 'conflict',
        existingSongId: 'song-1',
        message: 'Another song already uses this video.',
      },
    );
  });

  test('409 without fields still maps, with fallbacks', () => {
    assert.deepEqual(mapCorrectionResult(409, {}), {
      kind: 'conflict',
      existingSongId: '',
      message: 'Another song already uses this video.',
    });
  });

  test('unexpected statuses throw', () => {
    assert.throws(() => mapCorrectionResult(500, { message: 'x' }));
    assert.throws(() => mapCorrectionResult(204, null));
  });
});
