// --------------------------------------------------------------------------
// Tests for the song share-link helpers: per-source id validation, URL
// building/encoding (incl. the preview-only `&it=` extra on ytm links), and
// identity picking (youtubeId wins — carrying a valid iTunes id as
// `itunesId` when both are known — else the iTunes id, else no identity).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/song/utils/shareLink.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShareUrl,
  isValidShareId,
  pickShareIdentity,
} from './shareLink';
import { SHARE_LINK_BASE } from '../../../lib/shareLinkBase';

describe('isValidShareId', () => {
  test('accepts iTunes track ids (digits)', () => {
    assert.equal(isValidShareId('itunes', '1440833098'), true);
  });

  test('rejects non-digits for itunes, including backend UUIDs and video ids', () => {
    assert.equal(
      isValidShareId('itunes', '550e8400-e29b-41d4-a716-446655440000'),
      false,
    );
    assert.equal(isValidShareId('itunes', 'dQw4w9WgXcQ'), false);
    assert.equal(isValidShareId('itunes', '123abc'), false);
    assert.equal(isValidShareId('itunes', ''), false);
    assert.equal(isValidShareId('itunes', '   '), false);
  });

  test('accepts 11-char YouTube video ids', () => {
    assert.equal(isValidShareId('ytm', 'dQw4w9WgXcQ'), true);
    assert.equal(isValidShareId('ytm', 'aB3-xy_Z012'), true);
  });

  test('rejects wrong-length or bad-char video ids', () => {
    assert.equal(isValidShareId('ytm', 'dQw4w9WgXc'), false);
    assert.equal(isValidShareId('ytm', 'dQw4w9WgXcQ1'), false);
    assert.equal(isValidShareId('ytm', 'dQw4w9WgXc!'), false);
    assert.equal(isValidShareId('ytm', '1440833098'), false);
  });

  test('rejects non-strings and trims whitespace', () => {
    assert.equal(isValidShareId('ytm', null), false);
    assert.equal(isValidShareId('ytm', undefined), false);
    assert.equal(isValidShareId('ytm', 123), false);
    assert.equal(isValidShareId('itunes', '  1440833098  '), true);
    assert.equal(isValidShareId('ytm', '  dQw4w9WgXcQ  '), true);
  });
});

describe('buildShareUrl', () => {
  test('builds the itunes and ytm link shapes', () => {
    assert.equal(
      buildShareUrl('itunes', '1440833098'),
      `${SHARE_LINK_BASE}/song/1440833098?source=itunes`,
    );
    assert.equal(
      buildShareUrl('ytm', 'dQw4w9WgXcQ'),
      `${SHARE_LINK_BASE}/song/dQw4w9WgXcQ?source=ytm`,
    );
  });

  test('trims and encodes the id', () => {
    assert.equal(
      buildShareUrl('itunes', '  1440833098  '),
      `${SHARE_LINK_BASE}/song/1440833098?source=itunes`,
    );
    assert.equal(
      buildShareUrl('ytm', 'a b'),
      `${SHARE_LINK_BASE}/song/a%20b?source=ytm`,
    );
  });

  test('appends a valid iTunes id as preview-only &it= on ytm links', () => {
    assert.equal(
      buildShareUrl('ytm', 'dQw4w9WgXcQ', '1440833098'),
      `${SHARE_LINK_BASE}/song/dQw4w9WgXcQ?source=ytm&it=1440833098`,
    );
    assert.equal(
      buildShareUrl('ytm', 'dQw4w9WgXcQ', '  1440833098  '),
      `${SHARE_LINK_BASE}/song/dQw4w9WgXcQ?source=ytm&it=1440833098`,
    );
  });

  test('omits &it= when the iTunes id is missing or invalid', () => {
    for (const itunesId of [undefined, null, '', '   ', 'abc', '123abc', 'dQw4w9WgXcQ']) {
      assert.equal(
        buildShareUrl('ytm', 'dQw4w9WgXcQ', itunesId),
        `${SHARE_LINK_BASE}/song/dQw4w9WgXcQ?source=ytm`,
        String(itunesId),
      );
    }
  });

  test('never appends &it= to itunes links (the id already is the iTunes id)', () => {
    assert.equal(
      buildShareUrl('itunes', '1440833098', '1440833098'),
      `${SHARE_LINK_BASE}/song/1440833098?source=itunes`,
    );
  });
});

describe('pickShareIdentity', () => {
  test('prefers a valid youtubeId over the iTunes id', () => {
    assert.deepEqual(
      pickShareIdentity({
        youtubeId: 'dQw4w9WgXcQ',
        externalId: '1440833098',
      }),
      { source: 'ytm', id: 'dQw4w9WgXcQ', itunesId: '1440833098' },
    );
  });

  test('carries no itunesId when only a youtubeId is usable', () => {
    assert.deepEqual(pickShareIdentity({ youtubeId: 'dQw4w9WgXcQ' }), {
      source: 'ytm',
      id: 'dQw4w9WgXcQ',
    });
    // Invalid iTunes id alongside a valid youtubeId: &it= is omitted, the
    // ytm link itself stays valid.
    for (const externalId of ['', '123abc', '550e8400-e29b-41d4-a716-446655440000']) {
      assert.deepEqual(
        pickShareIdentity({ youtubeId: 'dQw4w9WgXcQ', externalId }),
        { source: 'ytm', id: 'dQw4w9WgXcQ' },
        externalId,
      );
    }
  });

  test('falls back to the iTunes id when youtubeId is missing or invalid', () => {
    assert.deepEqual(
      pickShareIdentity({ externalId: '1440833098' }),
      { source: 'itunes', id: '1440833098' },
    );
    assert.deepEqual(
      pickShareIdentity({
        youtubeId: 'too-short',
        externalId: '1440833098',
      }),
      { source: 'itunes', id: '1440833098' },
    );
    assert.deepEqual(
      pickShareIdentity({ youtubeId: '', externalId: '1440833098' }),
      { source: 'itunes', id: '1440833098' },
    );
  });

  test('returns null when nothing usable exists (caller hides Share)', () => {
    assert.equal(pickShareIdentity({}), null);
    assert.equal(
      pickShareIdentity({ youtubeId: null, externalId: null }),
      null,
    );
    assert.equal(pickShareIdentity({ youtubeId: '', externalId: '' }), null);
    // A backend UUID is not a shareable identity on either source.
    assert.equal(
      pickShareIdentity({
        externalId: '550e8400-e29b-41d4-a716-446655440000',
      }),
      null,
    );
    assert.equal(
      pickShareIdentity({ youtubeId: 'not a video id!!!' }),
      null,
    );
  });

  test('trims the winning id', () => {
    assert.deepEqual(
      pickShareIdentity({ youtubeId: '  dQw4w9WgXcQ  ' }),
      { source: 'ytm', id: 'dQw4w9WgXcQ' },
    );
    assert.deepEqual(
      pickShareIdentity({
        youtubeId: '  dQw4w9WgXcQ  ',
        externalId: '  1440833098  ',
      }),
      { source: 'ytm', id: 'dQw4w9WgXcQ', itunesId: '1440833098' },
    );
  });
});
