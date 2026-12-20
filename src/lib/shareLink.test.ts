// --------------------------------------------------------------------------
// Tests for the link-only share helper: payload shape per platform
// (Android message+title, iOS url+title, no message+url duplication) and
// dispatch through shareLinkOnly with a mocked Platform.OS / Share.share.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/lib/shareLink.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShareLinkPayload,
  shareLinkOnly,
  type ShareLinkPayload,
} from './shareLink';

const URL = 'https://music-sonic.vercel.app/song/1440833098?source=itunes';

describe('buildShareLinkPayload', () => {
  test('android: link as message, item title, no url field', () => {
    assert.deepEqual(buildShareLinkPayload({ url: URL, title: 'Midnight Run' }, 'android'), {
      message: URL,
      title: 'Midnight Run',
    });
  });

  test('ios: link as url, item title, no message field (no duplication)', () => {
    assert.deepEqual(buildShareLinkPayload({ url: URL, title: 'Midnight Run' }, 'ios'), {
      url: URL,
      title: 'Midnight Run',
    });
  });

  test('omits title when not provided, per platform', () => {
    assert.deepEqual(buildShareLinkPayload({ url: URL }, 'android'), { message: URL });
    assert.deepEqual(buildShareLinkPayload({ url: URL }, 'ios'), { url: URL });
  });

  test('non-android platforms take the url shape', () => {
    assert.deepEqual(buildShareLinkPayload({ url: URL, title: 'T' }, 'web'), {
      url: URL,
      title: 'T',
    });
  });
});

describe('shareLinkOnly', () => {
  test('dispatches the android payload for a mocked android Platform.OS', async () => {
    const seen: ShareLinkPayload[] = [];
    await shareLinkOnly(
      { url: URL, title: 'Midnight Run' },
      {
        platformOS: 'android',
        share: async (payload) => {
          seen.push(payload);
        },
      },
    );
    assert.deepEqual(seen, [{ message: URL, title: 'Midnight Run' }]);
  });

  test('dispatches the ios payload for a mocked ios Platform.OS', async () => {
    const seen: ShareLinkPayload[] = [];
    await shareLinkOnly(
      { url: URL, title: 'Midnight Run' },
      {
        platformOS: 'ios',
        share: async (payload) => {
          seen.push(payload);
        },
      },
    );
    assert.deepEqual(seen, [{ url: URL, title: 'Midnight Run' }]);
  });
});
