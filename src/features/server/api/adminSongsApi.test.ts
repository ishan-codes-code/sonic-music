// --------------------------------------------------------------------------
// Tests for the admin songs API (Manage Songs screen: list, search, sort,
// display helpers, local delete update, and GET/DELETE error mapping).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/server/api/adminSongsApi.test.js
//
// These files are never imported by app code, so Metro never bundles them.
//
// NOTE: useAdminSongs itself has no coverage here — it imports expo-router,
// React Query, and (via apiClient) SecureStore, none of which load under
// node:test, and this repo deliberately has no component-test framework (see
// docs/TOOLING.md). One-at-a-time deletes, refresh blocking, unknown-result
// reloads, and leave-mid-delete are therefore verified by reading the hook,
// not by tests; only the cache invalidation (a pure helper taking an
// injected client) is exercised directly.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_SONGS_DELETE_TIMEOUT_MS,
  ADMIN_SONGS_GET_TIMEOUT_MS,
  adminSongDisplaySubtitle,
  adminSongDisplayTitle,
  deleteAdminSong,
  filterAdminSongs,
  formatBytes,
  formatLastPlayed,
  getAdminSongs,
  invalidateAdminSongCaches,
  parseAdminSongDeleteResult,
  parseAdminSongEntry,
  parseAdminSongsList,
  removeAdminSongFromList,
  sortAdminSongs,
  type AdminSongEntry,
  type AdminSongsHttpClient,
  type AdminSongsList,
} from './adminSongsApi';

function makeSong(overrides?: Partial<AdminSongEntry>): AdminSongEntry {
  return {
    youtubeId: 'dQw4w9WgXcQ',
    songId: 'song-1',
    title: 'Never Gonna Give You Up',
    artists: ['Rick Astley'],
    image: 'https://example.com/art.jpg',
    sizeBytes: 1024,
    lastPlayedAt: '2026-11-20T12:00:00.000Z',
    ...overrides,
  };
}

function makeList(
  songs: AdminSongEntry[],
  overrides?: Partial<AdminSongsList>,
): AdminSongsList {
  return {
    mode: 'r2',
    totalCount: songs.length,
    totalBytes: songs.reduce((sum, song) => sum + song.sizeBytes, 0),
    songs,
    ...overrides,
  };
}

const VALID_ENTRY_BODY = {
  youtubeId: 'dQw4w9WgXcQ',
  songId: 'song-1',
  title: 'Never Gonna Give You Up',
  artists: ['Rick Astley'],
  image: 'https://example.com/art.jpg',
  sizeBytes: 1024,
  lastPlayedAt: '2026-11-20T12:00:00.000Z',
};

/** Mock client with recorded calls. */
function mockClient(impl: {
  get?: (url: string, config?: { timeout?: number }) => Promise<unknown>;
  delete?: (url: string, config?: { timeout?: number }) => Promise<unknown>;
}): {
  client: AdminSongsHttpClient;
  calls: { url: string; config?: unknown }[];
} {
  const calls: { url: string; config?: unknown }[] = [];
  return {
    calls,
    client: {
      get: async <T,>(
        url: string,
        config?: { timeout?: number },
      ): Promise<{ data: T }> => {
        calls.push({ url, config });
        return { data: (await impl.get?.(url, config)) as T };
      },
      delete: async <T,>(
        url: string,
        config?: { timeout?: number },
      ): Promise<{ data: T }> => {
        calls.push({ url, config });
        return { data: (await impl.delete?.(url, config)) as T };
      },
    },
  };
}

function httpError(status: number, data?: unknown): unknown {
  return { response: { status, data: data ?? {} }, message: `HTTP ${status}` };
}

function networkError(): unknown {
  return { request: {}, message: 'Network Error' };
}

function timeoutError(): unknown {
  return { code: 'ECONNABORTED', message: 'timeout of 30000ms exceeded' };
}

describe('parseAdminSongEntry', () => {
  test('parses a full valid entry', () => {
    assert.deepEqual(parseAdminSongEntry(VALID_ENTRY_BODY), {
      ...VALID_ENTRY_BODY,
    });
  });

  test('missing optionals read as null; empty artists allowed', () => {
    assert.deepEqual(
      parseAdminSongEntry({
        youtubeId: 'abc123',
        artists: [],
        sizeBytes: 0,
      }),
      {
        youtubeId: 'abc123',
        songId: null,
        title: null,
        artists: [],
        image: null,
        sizeBytes: 0,
        lastPlayedAt: null,
      },
    );
  });

  test('an invalid date string is accepted (renders as Never played)', () => {
    const parsed = parseAdminSongEntry({
      ...VALID_ENTRY_BODY,
      lastPlayedAt: 'not-a-date',
    });
    assert.equal(parsed?.lastPlayedAt, 'not-a-date');
  });

  test('rejects malformed entries', () => {
    for (const body of [
      null,
      'ok',
      [],
      { ...VALID_ENTRY_BODY, youtubeId: '' },
      { ...VALID_ENTRY_BODY, youtubeId: 42 },
      { ...VALID_ENTRY_BODY, songId: 42 },
      { ...VALID_ENTRY_BODY, title: 42 },
      { ...VALID_ENTRY_BODY, artists: 'Rick Astley' },
      { ...VALID_ENTRY_BODY, artists: ['Rick Astley', 42] },
      { ...VALID_ENTRY_BODY, image: 42 },
      { ...VALID_ENTRY_BODY, sizeBytes: -1 },
      { ...VALID_ENTRY_BODY, sizeBytes: Number.NaN },
      { ...VALID_ENTRY_BODY, sizeBytes: Number.POSITIVE_INFINITY },
      { ...VALID_ENTRY_BODY, sizeBytes: '1024' },
      { ...VALID_ENTRY_BODY, lastPlayedAt: 42 },
    ]) {
      assert.equal(
        parseAdminSongEntry(body),
        null,
        `accepted ${JSON.stringify(body)}`,
      );
    }
  });
});

describe('parseAdminSongsList', () => {
  const VALID_LIST_BODY = {
    mode: 'r2',
    totalCount: 1,
    totalBytes: 1024,
    songs: [VALID_ENTRY_BODY],
  };

  test('parses a full valid list', () => {
    assert.deepEqual(parseAdminSongsList(VALID_LIST_BODY), {
      mode: 'r2',
      totalCount: 1,
      totalBytes: 1024,
      songs: [{ ...VALID_ENTRY_BODY }],
    });
  });

  test('an empty song list is valid', () => {
    assert.deepEqual(
      parseAdminSongsList({
        mode: 'local',
        totalCount: 0,
        totalBytes: 0,
        songs: [],
      }),
      { mode: 'local', totalCount: 0, totalBytes: 0, songs: [] },
    );
  });

  test('rejects malformed lists', () => {
    for (const body of [
      null,
      'ok',
      [],
      { ...VALID_LIST_BODY, mode: 's3' },
      { ...VALID_LIST_BODY, totalCount: 1.5 },
      { ...VALID_LIST_BODY, totalCount: -1 },
      { ...VALID_LIST_BODY, totalBytes: -1 },
      { ...VALID_LIST_BODY, totalBytes: Number.NaN },
      { ...VALID_LIST_BODY, songs: VALID_ENTRY_BODY },
      // One bad entry rejects the whole list.
      {
        ...VALID_LIST_BODY,
        songs: [VALID_ENTRY_BODY, { ...VALID_ENTRY_BODY, sizeBytes: -1 }],
      },
    ]) {
      assert.equal(
        parseAdminSongsList(body),
        null,
        `accepted ${JSON.stringify(body)}`,
      );
    }
  });
});

describe('parseAdminSongDeleteResult', () => {
  test('parses a valid delete result', () => {
    assert.deepEqual(
      parseAdminSongDeleteResult({ deleted: true, youtubeId: 'abc123' }),
      { deleted: true, youtubeId: 'abc123' },
    );
  });

  test('rejects malformed results', () => {
    for (const body of [
      null,
      'ok',
      { deleted: true },
      { deleted: false, youtubeId: 'abc123' },
      { deleted: true, youtubeId: '' },
      { deleted: 'yes', youtubeId: 'abc123' },
    ]) {
      assert.equal(
        parseAdminSongDeleteResult(body),
        null,
        `accepted ${JSON.stringify(body)}`,
      );
    }
  });
});

describe('formatBytes', () => {
  test('zero, negative, and non-finite sizes read as 0 B', () => {
    assert.equal(formatBytes(0), '0 B');
    assert.equal(formatBytes(-5), '0 B');
    assert.equal(formatBytes(Number.NaN), '0 B');
    assert.equal(formatBytes(Number.POSITIVE_INFINITY), '0 B');
  });

  test('bytes stay whole; larger units show one decimal only when needed', () => {
    assert.equal(formatBytes(512), '512 B');
    assert.equal(formatBytes(1023), '1023 B');
    assert.equal(formatBytes(1024), '1 KB');
    assert.equal(formatBytes(1536), '1.5 KB');
    assert.equal(formatBytes(2048), '2 KB');
    assert.equal(formatBytes(5 * 1024 * 1024), '5 MB');
    assert.equal(formatBytes(2.5 * 1024 * 1024 * 1024), '2.5 GB');
    assert.equal(formatBytes(3 * 1024 * 1024 * 1024 * 1024), '3 TB');
  });
});

describe('formatLastPlayed', () => {
  test('null, blank, and invalid dates read as Never played', () => {
    assert.equal(formatLastPlayed(null), 'Never played');
    assert.equal(formatLastPlayed(''), 'Never played');
    assert.equal(formatLastPlayed('   '), 'Never played');
    assert.equal(formatLastPlayed('not-a-date'), 'Never played');
  });

  test('valid dates render as Last played <en-GB date>', () => {
    // Noon UTC keeps the calendar day stable across viewer timezones.
    assert.equal(
      formatLastPlayed('2026-11-20T12:00:00.000Z'),
      'Last played 20 Nov 2026',
    );
  });
});

describe('admin song display text', () => {
  test('title falls back to Unknown file', () => {
    assert.equal(adminSongDisplayTitle(makeSong()), 'Never Gonna Give You Up');
    assert.equal(
      adminSongDisplayTitle(makeSong({ title: null })),
      'Unknown file',
    );
  });

  test('subtitle prefers artists, then id, then Unknown Artist', () => {
    assert.equal(
      adminSongDisplaySubtitle(makeSong({ artists: ['A', 'B'] })),
      'A, B',
    );
    assert.equal(
      adminSongDisplaySubtitle(
        makeSong({ title: null, artists: [], youtubeId: 'xyz' }),
      ),
      'xyz',
    );
    assert.equal(
      adminSongDisplaySubtitle(makeSong({ artists: [] })),
      'Unknown Artist',
    );
  });
});

describe('filterAdminSongs', () => {
  const songs = [
    makeSong({ youtubeId: 'aaa', title: 'Blue Monday', artists: ['New Order'] }),
    makeSong({ youtubeId: 'bbb', title: 'Temptation', artists: ['Heaven 17'] }),
    makeSong({ youtubeId: 'xyz789', title: null, artists: [] }),
  ];

  test('blank queries return the list untouched (same reference)', () => {
    assert.equal(filterAdminSongs(songs, ''), songs);
    assert.equal(filterAdminSongs(songs, '   '), songs);
  });

  test('matches title, artists, and youtubeId case-insensitively', () => {
    assert.deepEqual(
      filterAdminSongs(songs, 'blue').map((song) => song.youtubeId),
      ['aaa'],
    );
    assert.deepEqual(
      filterAdminSongs(songs, 'HEAVEN').map((song) => song.youtubeId),
      ['bbb'],
    );
    assert.deepEqual(
      filterAdminSongs(songs, 'xyz').map((song) => song.youtubeId),
      ['xyz789'],
    );
    // A null title never matches on its own; the id still does.
    assert.deepEqual(
      filterAdminSongs(songs, '789').map((song) => song.youtubeId),
      ['xyz789'],
    );
  });

  test('trims the query and returns [] on no match', () => {
    assert.deepEqual(
      filterAdminSongs(songs, '  monday  ').map((song) => song.youtubeId),
      ['aaa'],
    );
    assert.deepEqual(filterAdminSongs(songs, 'nope'), []);
  });
});

describe('sortAdminSongs', () => {
  test('largest sorts by size desc, ties by youtubeId asc', () => {
    const songs = [
      makeSong({ youtubeId: 'b', sizeBytes: 100 }),
      makeSong({ youtubeId: 'a', sizeBytes: 100 }),
      makeSong({ youtubeId: 'c', sizeBytes: 999 }),
      makeSong({ youtubeId: 'd', sizeBytes: 50 }),
    ];

    assert.deepEqual(
      sortAdminSongs(songs, 'largest').map((song) => song.youtubeId),
      ['c', 'a', 'b', 'd'],
    );
  });

  test('least-recent puts never-played first, then oldest first', () => {
    const songs = [
      makeSong({ youtubeId: 'new', lastPlayedAt: '2026-11-20T12:00:00Z' }),
      makeSong({ youtubeId: 'never', lastPlayedAt: null }),
      makeSong({ youtubeId: 'old', lastPlayedAt: '2026-01-05T12:00:00Z' }),
      makeSong({ youtubeId: 'mid', lastPlayedAt: '2026-06-10T12:00:00Z' }),
    ];

    assert.deepEqual(
      sortAdminSongs(songs, 'least-recent').map((song) => song.youtubeId),
      ['never', 'old', 'mid', 'new'],
    );
  });

  test('least-recent ties break by size desc, then youtubeId asc', () => {
    const songs = [
      makeSong({ youtubeId: 'b', sizeBytes: 10, lastPlayedAt: null }),
      makeSong({ youtubeId: 'a', sizeBytes: 10, lastPlayedAt: null }),
      makeSong({ youtubeId: 'c', sizeBytes: 99, lastPlayedAt: null }),
      makeSong({
        youtubeId: 'e',
        sizeBytes: 10,
        lastPlayedAt: '2026-03-01T12:00:00Z',
      }),
      makeSong({
        youtubeId: 'd',
        sizeBytes: 10,
        lastPlayedAt: '2026-03-01T12:00:00Z',
      }),
    ];

    assert.deepEqual(
      sortAdminSongs(songs, 'least-recent').map((song) => song.youtubeId),
      ['c', 'a', 'b', 'd', 'e'],
    );
  });

  test('invalid dates count as never played', () => {
    const songs = [
      makeSong({ youtubeId: 'played', lastPlayedAt: '2026-03-01T12:00:00Z' }),
      makeSong({ youtubeId: 'broken', lastPlayedAt: 'not-a-date' }),
    ];

    assert.deepEqual(
      sortAdminSongs(songs, 'least-recent').map((song) => song.youtubeId),
      ['broken', 'played'],
    );
  });

  test('never mutates the input and returns a new array', () => {
    const songs = [
      makeSong({ youtubeId: 'b', sizeBytes: 1 }),
      makeSong({ youtubeId: 'a', sizeBytes: 2 }),
    ];
    const before = songs.map((song) => song.youtubeId);

    for (const sort of ['largest', 'least-recent'] as const) {
      const sorted = sortAdminSongs(songs, sort);
      assert.notEqual(sorted, songs);
      assert.deepEqual(
        songs.map((song) => song.youtubeId),
        before,
      );
    }
  });
});

describe('removeAdminSongFromList', () => {
  const songs = [
    makeSong({ youtubeId: 'a', sizeBytes: 100 }),
    makeSong({ youtubeId: 'b', sizeBytes: 300 }),
  ];

  test('removes the song and updates the totals', () => {
    const list = makeList(songs);

    const next = removeAdminSongFromList(list, 'b');

    assert.notEqual(next, list);
    assert.deepEqual(
      next.songs.map((song) => song.youtubeId),
      ['a'],
    );
    assert.equal(next.totalCount, 1);
    assert.equal(next.totalBytes, 100);
    assert.equal(next.mode, 'r2');
    // The input list is untouched.
    assert.equal(list.songs.length, 2);
    assert.equal(list.totalCount, 2);
    assert.equal(list.totalBytes, 400);
  });

  test('totals clamp at zero when the header disagrees', () => {
    const list = makeList(songs, { totalCount: 0, totalBytes: 50 });

    const next = removeAdminSongFromList(list, 'b');

    assert.equal(next.totalCount, 0);
    assert.equal(next.totalBytes, 0);
  });

  test('unknown ids return the list unchanged (same reference)', () => {
    const list = makeList(songs);

    assert.equal(removeAdminSongFromList(list, 'zzz'), list);
  });
});

describe('getAdminSongs', () => {
  const LIST_BODY = {
    mode: 'r2',
    totalCount: 1,
    totalBytes: 1024,
    songs: [VALID_ENTRY_BODY],
  };

  test('GETs /admin/songs with a bounded timeout', async () => {
    const { client, calls } = mockClient({
      get: async () => LIST_BODY,
    });

    const result = await getAdminSongs(client);

    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.url, '/admin/songs');
    assert.deepEqual(calls[0]?.config, {
      timeout: ADMIN_SONGS_GET_TIMEOUT_MS,
    });
    assert.equal(result.ok, true);
    assert.equal(result.ok ? result.list.totalCount : null, 1);
  });

  test('maps 403 to forbidden and 404 to outdated', async () => {
    const forbidden = await getAdminSongs(
      mockClient({
        get: async () => {
          throw httpError(403, { message: 'Forbidden' });
        },
      }).client,
    );
    assert.equal(forbidden.ok, false);
    assert.equal(forbidden.ok ? null : forbidden.code, 'forbidden');
    assert.match(
      forbidden.ok ? '' : forbidden.message,
      /[Aa]dmin access is required/,
    );

    const outdated = await getAdminSongs(
      mockClient({
        get: async () => {
          throw httpError(404, { message: 'Cannot GET /admin/songs' });
        },
      }).client,
    );
    assert.equal(outdated.ok, false);
    assert.equal(outdated.ok ? null : outdated.code, 'outdated');
    assert.match(outdated.ok ? '' : outdated.message, /update/);
  });

  test('maps 503 to unavailable with the backend message when present', async () => {
    const withMessage = await getAdminSongs(
      mockClient({
        get: async () => {
          throw httpError(503, { message: 'R2 is down for maintenance' });
        },
      }).client,
    );
    assert.equal(withMessage.ok, false);
    assert.equal(withMessage.ok ? null : withMessage.code, 'unavailable');
    assert.equal(
      withMessage.ok ? null : withMessage.message,
      'R2 is down for maintenance',
    );

    const withoutMessage = await getAdminSongs(
      mockClient({
        get: async () => {
          throw httpError(503, {});
        },
      }).client,
    );
    assert.equal(withoutMessage.ok, false);
    assert.equal(withoutMessage.ok ? null : withoutMessage.code, 'unavailable');
    assert.match(withoutMessage.ok ? '' : withoutMessage.message, /try again/);
  });

  test('maps 401, network, timeout, and bad shapes', async () => {
    const unauthorized = await getAdminSongs(
      mockClient({
        get: async () => {
          throw httpError(401, { message: 'Unauthorized' });
        },
      }).client,
    );
    assert.equal(unauthorized.ok, false);
    assert.equal(unauthorized.ok ? null : unauthorized.code, 'unauthorized');

    const unreachable = await getAdminSongs(
      mockClient({
        get: async () => {
          throw networkError();
        },
      }).client,
    );
    assert.equal(unreachable.ok, false);
    assert.equal(unreachable.ok ? null : unreachable.code, 'unreachable');

    const timedOut = await getAdminSongs(
      mockClient({
        get: async () => {
          throw timeoutError();
        },
      }).client,
    );
    assert.equal(timedOut.ok, false);
    assert.equal(timedOut.ok ? null : timedOut.code, 'timeout');

    const badShape = await getAdminSongs(
      mockClient({ get: async () => ({ mode: 's3' }) }).client,
    );
    assert.equal(badShape.ok, false);
    assert.equal(badShape.ok ? null : badShape.code, 'unexpected');
  });
});

describe('deleteAdminSong', () => {
  test('DELETEs the encoded id with a bounded timeout', async () => {
    const { client, calls } = mockClient({
      delete: async () => ({ deleted: true, youtubeId: 'a/b c' }),
    });

    const result = await deleteAdminSong(client, 'a/b c');

    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.url, '/admin/songs/a%2Fb%20c');
    assert.deepEqual(calls[0]?.config, {
      timeout: ADMIN_SONGS_DELETE_TIMEOUT_MS,
    });
    assert.deepEqual(result, { ok: true, youtubeId: 'a/b c' });
  });

  test('refuses unencodable ids without a request', async () => {
    const { client, calls } = mockClient({ delete: async () => ({}) });

    const result = await deleteAdminSong(client, '\uD800');

    assert.equal(result.ok, false);
    assert.equal(result.ok ? null : result.code, 'rejected');
    assert.equal(calls.length, 0);
  });

  test('maps 400, 403, and 404', async () => {
    const rejected = await deleteAdminSong(
      mockClient({
        delete: async () => {
          throw httpError(400, { message: 'Bad id' });
        },
      }).client,
      'abc',
    );
    assert.equal(rejected.ok, false);
    assert.equal(rejected.ok ? null : rejected.code, 'rejected');
    assert.equal(rejected.ok ? null : rejected.message, 'Bad id');

    const rejectedFallback = await deleteAdminSong(
      mockClient({
        delete: async () => {
          throw httpError(400, {});
        },
      }).client,
      'abc',
    );
    assert.equal(rejectedFallback.ok, false);
    assert.equal(
      rejectedFallback.ok ? null : rejectedFallback.code,
      'rejected',
    );

    const forbidden = await deleteAdminSong(
      mockClient({
        delete: async () => {
          throw httpError(403, { message: 'Forbidden' });
        },
      }).client,
      'abc',
    );
    assert.equal(forbidden.ok, false);
    assert.equal(forbidden.ok ? null : forbidden.code, 'forbidden');

    const outdated = await deleteAdminSong(
      mockClient({
        delete: async () => {
          throw httpError(404, { message: 'Cannot DELETE /admin/songs/abc' });
        },
      }).client,
      'abc',
    );
    assert.equal(outdated.ok, false);
    assert.equal(outdated.ok ? null : outdated.code, 'outdated');
  });

  test('maps 409 conflicts and 429 rate limits', async () => {
    const conflict = await deleteAdminSong(
      mockClient({
        delete: async () => {
          throw httpError(409, { message: 'Song is downloading' });
        },
      }).client,
      'abc',
    );
    assert.equal(conflict.ok, false);
    assert.equal(conflict.ok ? null : conflict.code, 'conflict');
    assert.equal(
      conflict.ok ? null : conflict.message,
      'Song is downloading',
    );

    const conflictFallback = await deleteAdminSong(
      mockClient({
        delete: async () => {
          throw httpError(409, {});
        },
      }).client,
      'abc',
    );
    assert.equal(conflictFallback.ok, false);
    assert.match(
      conflictFallback.ok ? '' : conflictFallback.message,
      /downloading/,
    );

    const limited = await deleteAdminSong(
      mockClient({
        delete: async () => {
          throw httpError(429, { message: 'Slow down' });
        },
      }).client,
      'abc',
    );
    assert.equal(limited.ok, false);
    assert.equal(limited.ok ? null : limited.code, 'rate-limited');
    assert.match(limited.ok ? '' : limited.message, /Wait a minute/);
  });

  test('maps 401, 503, unexpected, and bad shapes', async () => {
    const unauthorized = await deleteAdminSong(
      mockClient({
        delete: async () => {
          throw httpError(401, { message: 'Unauthorized' });
        },
      }).client,
      'abc',
    );
    assert.equal(unauthorized.ok, false);
    assert.equal(unauthorized.ok ? null : unauthorized.code, 'unauthorized');

    const unavailable = await deleteAdminSong(
      mockClient({
        delete: async () => {
          throw httpError(503, {});
        },
      }).client,
      'abc',
    );
    assert.equal(unavailable.ok, false);
    assert.equal(unavailable.ok ? null : unavailable.code, 'unavailable');

    const unexpected = await deleteAdminSong(
      mockClient({
        delete: async () => {
          throw httpError(500, { message: 'Boom' });
        },
      }).client,
      'abc',
    );
    assert.equal(unexpected.ok, false);
    assert.equal(unexpected.ok ? null : unexpected.code, 'unexpected');
    assert.equal(unexpected.ok ? null : unexpected.message, 'Boom');

    const badShape = await deleteAdminSong(
      mockClient({ delete: async () => ({ deleted: false }) }).client,
      'abc',
    );
    assert.equal(badShape.ok, false);
    assert.equal(badShape.ok ? null : badShape.code, 'unexpected');
  });

  test('timeout and connection loss stay unknown (never resent)', async () => {
    const timedOut = await deleteAdminSong(
      mockClient({
        delete: async () => {
          throw timeoutError();
        },
      }).client,
      'abc',
    );
    assert.equal(timedOut.ok, false);
    assert.equal(timedOut.ok ? null : timedOut.code, 'timeout');

    const unreachable = await deleteAdminSong(
      mockClient({
        delete: async () => {
          throw networkError();
        },
      }).client,
      'abc',
    );
    assert.equal(unreachable.ok, false);
    assert.equal(unreachable.ok ? null : unreachable.code, 'unreachable');
  });
});

describe('invalidateAdminSongCaches', () => {
  test('drops both stream-holding caches, never a full clear', () => {
    const keys: string[][] = [];
    invalidateAdminSongCaches({
      invalidateQueries: (args: { queryKey: string[] }) => {
        keys.push(args.queryKey);
      },
    });

    assert.deepEqual(keys, [['collection'], ['playlistSongs']]);
  });
});
