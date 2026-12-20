// --------------------------------------------------------------------------
// Tests for the pure sharing-error readers + messages the share flows run.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/library/utils/shareErrors.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  shareActionErrorMessage,
  shareErrorCode,
  shareErrorStatus,
} from './shareErrors';

/** Minimal axios-shaped error: { response: { status, data } }. */
const axiosError = (status: unknown, data: unknown) => ({
  response: { status, data },
});

describe('shareErrorCode', () => {
  test('reads the backend code', () => {
    assert.equal(
      shareErrorCode(axiosError(503, { message: 'x', code: 'SHARING_UNAVAILABLE' })),
      'SHARING_UNAVAILABLE',
    );
  });

  test('reads null without an axios shape', () => {
    assert.equal(shareErrorCode(null), null);
    assert.equal(shareErrorCode(undefined), null);
    assert.equal(shareErrorCode(new Error('boom')), null);
    assert.equal(shareErrorCode({}), null);
    assert.equal(shareErrorCode({ response: null }), null);
    assert.equal(shareErrorCode(axiosError(500, null)), null);
    assert.equal(shareErrorCode(axiosError(500, 'gone')), null);
  });

  test('reads null for a missing or non-string code', () => {
    assert.equal(shareErrorCode(axiosError(500, { message: 'x' })), null);
    assert.equal(shareErrorCode(axiosError(500, { code: '' })), null);
    assert.equal(shareErrorCode(axiosError(500, { code: 503 })), null);
  });
});

describe('shareErrorStatus', () => {
  test('reads the HTTP status', () => {
    assert.equal(shareErrorStatus(axiosError(429, {})), 429);
  });

  test('reads null without a numeric status', () => {
    assert.equal(shareErrorStatus(null), null);
    assert.equal(shareErrorStatus({}), null);
    assert.equal(shareErrorStatus({ response: {} }), null);
    assert.equal(shareErrorStatus(axiosError('429', {})), null);
  });
});

describe('shareActionErrorMessage', () => {
  test('maps the sharing codes', () => {
    assert.equal(
      shareActionErrorMessage(
        axiosError(503, { code: 'SHARING_UNAVAILABLE' }),
      ),
      'Playlist sharing is temporarily unavailable. Try again later.',
    );
    assert.equal(
      shareActionErrorMessage(
        axiosError(429, { code: 'SHARING_RATE_LIMITED' }),
      ),
      'Too many share requests. Try again later.',
    );
    assert.equal(
      shareActionErrorMessage(axiosError(404, { code: 'SHARE_NOT_FOUND' })),
      'This playlist is no longer shared',
    );
  });

  test('publishing with no songs reports "Add a song first"', () => {
    assert.equal(
      shareActionErrorMessage(axiosError(400, { message: 'empty' }), {
        isPublish: true,
      }),
      'Add a song first',
    );
  });

  test('other 400s and unknown errors read generic', () => {
    assert.equal(
      shareActionErrorMessage(axiosError(400, { message: 'bad' })),
      'Something went wrong. Try again later.',
    );
    assert.equal(
      shareActionErrorMessage(new Error('boom')),
      'Something went wrong. Try again later.',
    );
    assert.equal(
      shareActionErrorMessage(null),
      'Something went wrong. Try again later.',
    );
  });
});
