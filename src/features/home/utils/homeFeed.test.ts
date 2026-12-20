// --------------------------------------------------------------------------
// Tests for the home-section pure mappers: mix identities never fall back to
// externalId playback, covers cap at 4 images, and because-you-played rows
// only keep items carrying a youtubeId (as source 'ytm').
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir .test-build
//   node --test .test-build/src/features/home/utils/homeFeed.test.js
//
// The build must live inside the checkout (not /tmp): this suite imports
// @tanstack/react-query, which node resolves from the checkout's node_modules.
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { QueryClient } from '@tanstack/react-query';
import {
    buildHomePlayPayload,
    hasHomeItemIdentity,
    mixCoverImages,
    homeSectionStorageKey,
    mixTrackId,
    parseStoredHomeSection,
    restoreStoredHomeSection,
    toYtmSearchResult,
    toYtmSearchResults,
} from './homeFeed';
import type { HomeSectionItem } from '../types';

function makeItem(overrides: Partial<HomeSectionItem> = {}): HomeSectionItem {
    return {
        songId: null,
        youtubeId: null,
        trackKey: null,
        trackName: 'Track One',
        artistName: 'Artist One',
        image: null,
        duration: null,
        ...overrides,
    };
}

describe('mixTrackId', () => {
    test('prefers songId, then youtubeId, then trackKey', () => {
        assert.equal(
            mixTrackId(makeItem({ songId: 's1', youtubeId: 'y1', trackKey: 'k1' })),
            's1',
        );
        assert.equal(mixTrackId(makeItem({ youtubeId: 'y1', trackKey: 'k1' })), 'y1');
        assert.equal(mixTrackId(makeItem({ trackKey: 'k1' })), 'k1');
        assert.equal(mixTrackId(makeItem()), null);
    });
});

describe('buildHomePlayPayload', () => {
    test('server songs play by songId only', () => {
        assert.deepEqual(
            buildHomePlayPayload(makeItem({ songId: 's1', youtubeId: 'y1' })),
            { songId: 's1' },
        );
    });

    test('youtube items play by youtubeId, never externalId', () => {
        const payload = buildHomePlayPayload(
            makeItem({ youtubeId: 'y1', trackKey: 'k1', image: 'img', duration: 200 }),
        );
        assert.deepEqual(payload, {
            trackName: 'Track One',
            artistName: 'Artist One',
            image: 'img',
            duration: 200,
            youtubeId: 'y1',
        });
        assert.equal(payload && 'externalId' in payload, false);
    });

    test('trackKey-only items play by trackKey, never externalId', () => {
        const payload = buildHomePlayPayload(makeItem({ trackKey: 'k1' }));
        assert.deepEqual(payload, {
            trackName: 'Track One',
            artistName: 'Artist One',
            image: undefined,
            duration: undefined,
            trackKey: 'k1',
        });
    });

    test('items with no identity cannot play', () => {
        assert.equal(buildHomePlayPayload(makeItem()), null);
    });
});

describe('mixCoverImages', () => {
    test('collects up to 4 non-null images in order', () => {
        const items = [
            makeItem({ image: 'a' }),
            makeItem({ image: null }),
            makeItem({ image: 'b' }),
            makeItem({ image: 'c' }),
            makeItem({ image: 'd' }),
            makeItem({ image: 'e' }),
        ];
        assert.deepEqual(mixCoverImages(items), ['a', 'b', 'c', 'd']);
        assert.deepEqual(mixCoverImages([]), []);
    });
});

describe('toYtmSearchResult', () => {
    test('maps youtube items as source ytm rows', () => {
        const row = toYtmSearchResult(
            makeItem({ youtubeId: 'y1', image: 'img', duration: 185 }),
        );
        assert.deepEqual(row, {
            id: 'y1',
            title: 'Track One',
            artist: 'Artist One',
            album: '',
            artwork: 'img',
            preview: '',
            duration: '3:05',
            durationSec: 185,
            year: '',
            genre: 'Music',
            type: 'song',
            source: 'ytm',
            youtubeId: 'y1',
        });
    });

    test('skips items without a youtubeId', () => {
        assert.equal(toYtmSearchResult(makeItem({ songId: 's1' })), null);
        assert.equal(toYtmSearchResult(makeItem({ trackKey: 'k1' })), null);
        assert.deepEqual(
            toYtmSearchResults([
                makeItem({ youtubeId: 'y1' }),
                makeItem({ songId: 's1' }),
                makeItem({ youtubeId: 'y2' }),
            ]).map((row) => row.id),
            ['y1', 'y2'],
        );
    });
});

describe('homeSectionStorageKey', () => {
    test('scopes the key by server, user, and section', () => {
        assert.equal(
            homeSectionStorageKey('https://a.example.com', 'u1', 'on-repeat'),
            'home-sections:v1:https%3A%2F%2Fa.example.com:u1:on-repeat',
        );
        assert.notEqual(
            homeSectionStorageKey('https://a.example.com', 'u1', 'on-repeat'),
            homeSectionStorageKey('https://a.example.com', 'u2', 'on-repeat'),
        );
        assert.notEqual(
            homeSectionStorageKey('https://a.example.com', 'u1', 'on-repeat'),
            homeSectionStorageKey('https://b.example.com', 'u1', 'on-repeat'),
        );
        assert.notEqual(
            homeSectionStorageKey('https://a.example.com', 'u1', 'on-repeat'),
            homeSectionStorageKey('https://a.example.com', 'u1', 'rediscover'),
        );
    });
});

describe('hasHomeItemIdentity', () => {
    test('requires at least one of songId, youtubeId, trackKey', () => {
        assert.equal(hasHomeItemIdentity(makeItem({ songId: 's1' })), true);
        assert.equal(hasHomeItemIdentity(makeItem({ youtubeId: 'y1' })), true);
        assert.equal(hasHomeItemIdentity(makeItem({ trackKey: 'k1' })), true);
        assert.equal(hasHomeItemIdentity(makeItem()), false);
    });
});

describe('parseStoredHomeSection', () => {
    test('drops restored items with no identity', () => {
        const raw = JSON.stringify({
            title: 'On Repeat',
            items: [
                { songId: 's1', youtubeId: null, trackKey: null, trackName: 'A', artistName: 'AA', image: null, duration: 10 },
                { songId: null, youtubeId: null, trackKey: null, trackName: 'B', artistName: 'BB', image: null, duration: 20 },
                { songId: null, youtubeId: 'y3', trackKey: null, trackName: 'C', artistName: 'CC', image: 'img', duration: null },
                { songId: null, youtubeId: null, trackKey: 'k4', trackName: 'D', artistName: 'DD', image: null, duration: 40 },
            ],
        });
        const parsed = parseStoredHomeSection(raw);
        assert.equal(parsed?.title, 'On Repeat');
        assert.deepEqual(
            parsed?.items.map((item) => item.trackName),
            ['A', 'C', 'D'],
        );
    });

    test('rejects malformed copies', () => {
        assert.equal(parseStoredHomeSection(null), null);
        assert.equal(parseStoredHomeSection('not json'), null);
        assert.equal(parseStoredHomeSection('null'), null);
        assert.equal(parseStoredHomeSection('42'), null);
        assert.equal(parseStoredHomeSection('[]'), null);
        assert.equal(parseStoredHomeSection(JSON.stringify({ items: [] })), null);
        assert.equal(parseStoredHomeSection(JSON.stringify({ title: 'T', items: 'nope' })), null);
    });
});

describe('restoreStoredHomeSection', () => {
    const stored = { title: 'Stored', items: [makeItem({ songId: 's1' })] };
    const fresh = { title: 'Fresh', items: [makeItem({ songId: 's2' })] };

    test('restores into an empty cache stamped updatedAt 0 (stale)', () => {
        const client = new QueryClient();
        assert.equal(restoreStoredHomeSection(client, 'on-repeat', stored), true);
        const state = client.getQueryState(['home', 'on-repeat']);
        assert.deepEqual(state?.data, stored);
        assert.equal(state?.dataUpdatedAt, 0);
    });

    test('never replaces fresher network data', () => {
        const client = new QueryClient();
        client.setQueryData(['home', 'on-repeat'], fresh);
        const before = client.getQueryState(['home', 'on-repeat'])?.dataUpdatedAt;
        assert.ok(before !== undefined && before > 0);
        assert.equal(restoreStoredHomeSection(client, 'on-repeat', stored), false);
        assert.deepEqual(client.getQueryData(['home', 'on-repeat']), fresh);
        assert.equal(client.getQueryState(['home', 'on-repeat'])?.dataUpdatedAt, before);
    });

    test('replaces a previous stale restore (updatedAt 0)', () => {
        const client = new QueryClient();
        assert.equal(restoreStoredHomeSection(client, 'rediscover', stored), true);
        assert.equal(restoreStoredHomeSection(client, 'rediscover', fresh), true);
        assert.deepEqual(client.getQueryData(['home', 'rediscover']), fresh);
        assert.equal(client.getQueryState(['home', 'rediscover'])?.dataUpdatedAt, 0);
    });
});
