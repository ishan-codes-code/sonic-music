// --------------------------------------------------------------------------
// Table-driven tests for extractYoutubeId: accepted URL shapes, bare ids,
// and the rejection list (lookalike hosts, playlists without v=, bad ids).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/playback/utils/extractYoutubeId.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { extractYoutubeId } from './extractYoutubeId';

const ID = 'dQw4w9WgXcQ';

describe('extractYoutubeId accepts', () => {
  const cases: Array<[string, string]> = [
    ['watch URL', `https://www.youtube.com/watch?v=${ID}`],
    ['watch URL, no www', `https://youtube.com/watch?v=${ID}`],
    ['watch URL, mobile host', `https://m.youtube.com/watch?v=${ID}`],
    ['watch URL, music host', `https://music.youtube.com/watch?v=${ID}`],
    ['watch URL, extra params', `https://www.youtube.com/watch?v=${ID}&list=PLx&t=42s`],
    ['watch URL, v= not first', `https://www.youtube.com/watch?list=PLx&v=${ID}`],
    ['watch URL, http scheme', `http://www.youtube.com/watch?v=${ID}`],
    ['watch URL, missing scheme', `www.youtube.com/watch?v=${ID}`],
    ['watch URL, uppercase host', `HTTPS://WWW.YOUTUBE.COM/watch?v=${ID}`],
    ['watch URL, surrounding whitespace', `  https://youtu.be/${ID}  `],
    ['short link', `https://youtu.be/${ID}`],
    ['short link, timestamp param', `https://youtu.be/${ID}?t=42`],
    ['short link, missing scheme', `youtu.be/${ID}`],
    ['shorts', `https://www.youtube.com/shorts/${ID}`],
    ['shorts with query', `https://www.youtube.com/shorts/${ID}?feature=share`],
    ['embed', `https://www.youtube.com/embed/${ID}`],
    ['live', `https://www.youtube.com/live/${ID}`],
    ['bare id', ID],
    ['bare id with dashes/underscores', 'AbC-123_xYz'],
  ];
  for (const [name, input] of cases) {
    test(name, () => {
      const expected = name === 'bare id with dashes/underscores' ? input : ID;
      assert.equal(extractYoutubeId(input), expected);
    });
  }
});

describe('extractYoutubeId rejects', () => {
  const cases: Array<[string, string]> = [
    ['empty string', ''],
    ['whitespace only', '   '],
    ['lookalike host (subdomain of evil)', `https://youtube.com.evil.com/watch?v=${ID}`],
    ['lookalike host (prefix)', `https://notyoutube.com/watch?v=${ID}`],
    ['lookalike host (suffix)', `https://youtube.com.fake.io/${ID}`],
    ['unrelated host', `https://vimeo.com/watch?v=${ID}`],
    ['playlist without v=', 'https://www.youtube.com/playlist?list=PL1234567890'],
    ['watch without v=', 'https://www.youtube.com/watch?list=PL1234567890'],
    ['short link without id', 'https://youtu.be/'],
    ['bare host', 'https://www.youtube.com'],
    ['short id', 'abc123'],
    ['long id', 'abc1234567890'],
    ['id with illegal chars', 'abc 123!@#x'],
    ['watch with short v=', 'https://www.youtube.com/watch?v=abc123'],
    ['watch with long v=', 'https://www.youtube.com/watch?v=abc1234567890'],
    ['wrong scheme', `ftp://www.youtube.com/watch?v=${ID}`],
    ['bare path id (not a listed shape)', `https://www.youtube.com/${ID}`],
    ['random text', 'never gonna give you up'],
  ];
  for (const [name, input] of cases) {
    test(name, () => {
      assert.equal(extractYoutubeId(input), null);
    });
  }
});

describe('extractYoutubeId never throws', () => {
  test('garbage in, null out', () => {
    const inputs = [
      '::::',
      'http://',
      'https:///watch?v=',
      'youtu.be',
      '?v=',
      '/shorts/',
      'v='.repeat(100),
    ];
    for (const input of inputs) {
      assert.equal(extractYoutubeId(input), null);
    }
  });
});
