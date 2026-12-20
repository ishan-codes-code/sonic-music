// --------------------------------------------------------------------------
// Tests for playlist share-link building, validation, and parsing.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/library/utils/playlistShareLink.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPlaylistShareUrl,
  isValidPlaylistShareId,
  parsePlaylistShareId,
  playlistSystemRedirect,
} from './playlistShareLink';
import { SHARE_LINK_BASE } from '../../../lib/shareLinkBase';

const ID = 'Ab3dEf7hJ2';

describe('buildPlaylistShareUrl', () => {
  test('builds the /p/<shareId> link on the share host', () => {
    assert.equal(
      buildPlaylistShareUrl(ID),
      `${SHARE_LINK_BASE}/p/${ID}`,
    );
  });

  test('trims the id', () => {
    assert.equal(
      buildPlaylistShareUrl(`  ${ID}  `),
      `${SHARE_LINK_BASE}/p/${ID}`,
    );
  });

  test('binds the issuing server when known', () => {
    assert.equal(
      buildPlaylistShareUrl(ID, 'https://sonic.example.com'),
      `${SHARE_LINK_BASE}/p/${ID}?issuer=https%3A%2F%2Fsonic.example.com`,
    );
    assert.equal(
      buildPlaylistShareUrl(ID, 'http://192.168.1.10:3000 '),
      `${SHARE_LINK_BASE}/p/${ID}?issuer=http%3A%2F%2F192.168.1.10%3A3000`,
    );
    // Unknown/blank issuer keeps the bare link.
    assert.equal(buildPlaylistShareUrl(ID, null), `${SHARE_LINK_BASE}/p/${ID}`);
    assert.equal(buildPlaylistShareUrl(ID, '  '), `${SHARE_LINK_BASE}/p/${ID}`);
  });
});

describe('isValidPlaylistShareId', () => {
  test('accepts exactly 10 ASCII alphanumerics', () => {
    assert.equal(isValidPlaylistShareId(ID), true);
    assert.equal(isValidPlaylistShareId('0123456789'), true);
    assert.equal(isValidPlaylistShareId('ABCDEFGHIJ'), true);
    assert.equal(isValidPlaylistShareId('abcdefghij'), true);
  });

  test('rejects anything else', () => {
    assert.equal(isValidPlaylistShareId('Ab3dEf7hJ'), false); // 9 chars
    assert.equal(isValidPlaylistShareId('Ab3dEf7hJ22'), false); // 11 chars
    assert.equal(isValidPlaylistShareId('Ab3dEf7hJ-'), false);
    assert.equal(isValidPlaylistShareId('Ab3dEf7h J'), false);
    assert.equal(isValidPlaylistShareId(` ${ID} `), false);
    assert.equal(isValidPlaylistShareId(''), false);
    assert.equal(isValidPlaylistShareId(null), false);
    assert.equal(isValidPlaylistShareId(undefined), false);
    assert.equal(isValidPlaylistShareId(1234567890), false);
  });
});

describe('parsePlaylistShareId', () => {
  test('parses the https form', () => {
    assert.equal(
      parsePlaylistShareId(`${SHARE_LINK_BASE}/p/${ID}`),
      ID,
    );
  });

  test('ignores trailing slash, query, and fragment on the https form', () => {
    assert.equal(
      parsePlaylistShareId(`${SHARE_LINK_BASE}/p/${ID}/`),
      ID,
    );
    assert.equal(
      parsePlaylistShareId(`${SHARE_LINK_BASE}/p/${ID}?utm=x`),
      ID,
    );
    assert.equal(
      parsePlaylistShareId(`${SHARE_LINK_BASE}/p/${ID}#top`),
      ID,
    );
  });

  test('parses the sonic:// and bare path forms', () => {
    assert.equal(parsePlaylistShareId(`sonic://playlist/${ID}`), ID);
    assert.equal(parsePlaylistShareId(`sonic://playlist/${ID}/`), ID);
    assert.equal(parsePlaylistShareId(`/playlist/${ID}`), ID);
    assert.equal(parsePlaylistShareId(`playlist/${ID}`), ID);
  });

  test('rejects wrong hosts, wrong paths, and malformed ids', () => {
    assert.equal(
      parsePlaylistShareId(`https://evil.example.com/p/${ID}`),
      null,
    );
    assert.equal(
      parsePlaylistShareId(`${SHARE_LINK_BASE}/song/${ID}?source=ytm`),
      null,
    );
    assert.equal(
      parsePlaylistShareId(`${SHARE_LINK_BASE}/p/too-short`),
      null,
    );
    assert.equal(parsePlaylistShareId('sonic://playlist/xyz'), null);
    assert.equal(parsePlaylistShareId('sonic://playlist/'), null);
    assert.equal(parsePlaylistShareId('sonic://song/xyz?source=ytm'), null);
    assert.equal(parsePlaylistShareId(''), null);
    assert.equal(parsePlaylistShareId(null), null);
  });
});

describe('playlistSystemRedirect', () => {
  test('maps sonic://playlist/<id> to /p/<id>', () => {
    assert.equal(
      playlistSystemRedirect(`sonic://playlist/${ID}`),
      `/p/${ID}`,
    );
    assert.equal(playlistSystemRedirect(`/playlist/${ID}`), `/p/${ID}`);
    assert.equal(playlistSystemRedirect(`playlist/${ID}`), `/p/${ID}`);
  });

  test('redirects malformed ids too (the screen reports them)', () => {
    assert.equal(playlistSystemRedirect('sonic://playlist/xyz'), '/p/xyz');
  });

  test('leaves everything else unchanged', () => {
    assert.equal(
      playlistSystemRedirect(`${SHARE_LINK_BASE}/p/${ID}`),
      null,
    );
    assert.equal(
      playlistSystemRedirect(`${SHARE_LINK_BASE}/song/abc?source=ytm`),
      null,
    );
    assert.equal(playlistSystemRedirect('sonic://song/abc'), null);
    assert.equal(playlistSystemRedirect('sonic://playlist/'), null);
    assert.equal(playlistSystemRedirect('/home'), null);
    assert.equal(playlistSystemRedirect(''), null);
    assert.equal(playlistSystemRedirect(null), null);
  });
});
