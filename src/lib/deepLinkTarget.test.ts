// --------------------------------------------------------------------------
// Tests for the pending deep-link target: every incoming link form maps onto
// the in-app target (or records nothing), and the pending slot round-trips.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/lib/deepLinkTarget.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearPendingDeepLinkTarget,
  extractDeepLinkTarget,
  getPendingDeepLinkTarget,
  setPendingDeepLinkTarget,
} from './deepLinkTarget';

const ID = 'Ab3dEf7hJ2';

describe('extractDeepLinkTarget', () => {
  test('bare /p/<id> passes through', () => {
    assert.equal(extractDeepLinkTarget(`/p/${ID}`), `/p/${ID}`);
  });

  test('https share link maps to /p/<id>', () => {
    assert.equal(
      extractDeepLinkTarget(`https://music-sonic.vercel.app/p/${ID}`),
      `/p/${ID}`,
    );
  });

  test('sonic://playlist/<id> maps to /p/<id>', () => {
    assert.equal(extractDeepLinkTarget(`sonic://playlist/${ID}`), `/p/${ID}`);
  });

  test('bare /playlist/<id> maps to /p/<id>', () => {
    assert.equal(extractDeepLinkTarget(`/playlist/${ID}`), `/p/${ID}`);
  });

  test('malformed playlist ids record nothing', () => {
    assert.equal(extractDeepLinkTarget('/p/too-short'), null);
    assert.equal(extractDeepLinkTarget('/p/way-too-long-for-a-share-id'), null);
    assert.equal(extractDeepLinkTarget('/p/abc-123_def!'), null);
    assert.equal(extractDeepLinkTarget('/p/'), null);
    assert.equal(extractDeepLinkTarget('/p'), null);
    assert.equal(extractDeepLinkTarget(`sonic://playlist/not-valid`), null);
  });

  test('song links map to /song/<id> with the query preserved', () => {
    assert.equal(
      extractDeepLinkTarget('/song/dQw4w9WgXcQ?source=ytm'),
      '/song/dQw4w9WgXcQ?source=ytm',
    );
    assert.equal(
      extractDeepLinkTarget(
        'https://music-sonic.vercel.app/song/1440833098?source=itunes',
      ),
      '/song/1440833098?source=itunes',
    );
    assert.equal(
      extractDeepLinkTarget('sonic://song/dQw4w9WgXcQ?source=ytm'),
      '/song/dQw4w9WgXcQ?source=ytm',
    );
  });

  test('ytm song links keep a valid preview-only &it= param', () => {
    assert.equal(
      extractDeepLinkTarget('/song/dQw4w9WgXcQ?source=ytm&it=1440833098'),
      '/song/dQw4w9WgXcQ?source=ytm&it=1440833098',
    );
    assert.equal(
      extractDeepLinkTarget(
        'https://music-sonic.vercel.app/song/dQw4w9WgXcQ?source=ytm&it=1440833098',
      ),
      '/song/dQw4w9WgXcQ?source=ytm&it=1440833098',
    );
    assert.equal(
      extractDeepLinkTarget('sonic://song/dQw4w9WgXcQ?source=ytm&it=1440833098'),
      '/song/dQw4w9WgXcQ?source=ytm&it=1440833098',
    );
  });

  test('ytm song links without &it= and itunes-only links parse as before', () => {
    assert.equal(
      extractDeepLinkTarget('/song/dQw4w9WgXcQ?source=ytm'),
      '/song/dQw4w9WgXcQ?source=ytm',
    );
    assert.equal(
      extractDeepLinkTarget('/song/1440833098?source=itunes'),
      '/song/1440833098?source=itunes',
    );
  });

  test('malformed &it= is dropped and the song link stays valid', () => {
    for (const href of [
      '/song/dQw4w9WgXcQ?source=ytm&it=abc',
      '/song/dQw4w9WgXcQ?source=ytm&it=123abc',
      '/song/dQw4w9WgXcQ?source=ytm&it=',
      '/song/dQw4w9WgXcQ?it=abc&source=ytm',
      'https://music-sonic.vercel.app/song/dQw4w9WgXcQ?source=ytm&it=dQw4w9WgXcQ',
    ]) {
      assert.equal(
        extractDeepLinkTarget(href),
        '/song/dQw4w9WgXcQ?source=ytm',
        href,
      );
    }
  });

  test('remote album links map to /collections/<id> with the query preserved', () => {
    assert.equal(
      extractDeepLinkTarget(
        'https://music-sonic.vercel.app/collections/123?isRemote=true',
      ),
      '/collections/123?isRemote=true',
    );
    assert.equal(
      extractDeepLinkTarget('sonic://collections/123?isRemote=true'),
      '/collections/123?isRemote=true',
    );
    assert.equal(
      extractDeepLinkTarget('/collections/123?isRemote=true'),
      '/collections/123?isRemote=true',
    );
  });

  test('non-remote album links record nothing', () => {
    assert.equal(extractDeepLinkTarget('/collections/123'), null);
    assert.equal(
      extractDeepLinkTarget('/collections/123?isRemote=false'),
      null,
    );
    assert.equal(extractDeepLinkTarget('/collections/'), null);
  });

  test('empty song segments record nothing', () => {
    assert.equal(extractDeepLinkTarget('/song/'), null);
    assert.equal(extractDeepLinkTarget('/song'), null);
  });

  test('app screens and notification taps record nothing', () => {
    for (const href of [
      '/',
      '/home',
      '/login',
      '/library',
      '/player',
      '/collections/abc',
      'sonic://notification.click',
      '/notification.click',
    ]) {
      assert.equal(extractDeepLinkTarget(href), null, href);
    }
  });

  test('garbage never throws and records nothing', () => {
    for (const href of [
      '',
      '   ',
      'not a url',
      'ftp://example.com/p/Ab3dEf7hJ2',
      '/p/%E0%A4%A',
      null,
      undefined,
      42,
      {},
    ]) {
      assert.equal(extractDeepLinkTarget(href), null, String(href));
    }
  });
});

describe('pending slot', () => {
  test('starts empty and round-trips set/get/clear', () => {
    clearPendingDeepLinkTarget();
    assert.equal(getPendingDeepLinkTarget(), null);
    setPendingDeepLinkTarget(`/p/${ID}`);
    assert.equal(getPendingDeepLinkTarget(), `/p/${ID}`);
    setPendingDeepLinkTarget('/song/abc?source=ytm');
    assert.equal(getPendingDeepLinkTarget(), '/song/abc?source=ytm');
    clearPendingDeepLinkTarget();
    assert.equal(getPendingDeepLinkTarget(), null);
  });

  test('setting null clears', () => {
    setPendingDeepLinkTarget(`/p/${ID}`);
    setPendingDeepLinkTarget(null);
    assert.equal(getPendingDeepLinkTarget(), null);
  });
});
