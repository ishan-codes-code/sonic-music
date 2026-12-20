// --------------------------------------------------------------------------
// Tests for searchWithFallback: primary search wins, empty results or a
// non-abort primary failure fall back to the secondary search, and aborts
// propagate without ever triggering the fallback.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/search/utils/searchWithFallback.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { searchWithFallback } from './searchWithFallback';
import type { SearchFn } from './searchWithFallback';
import type { CleanedSearchResult } from '../types';

function makeRow(id: string): CleanedSearchResult {
  return {
    id,
    title: 'title',
    artist: 'artist',
    album: '',
    artwork: undefined,
    preview: '',
    duration: '3:00',
    year: '',
    genre: '',
    type: 'song',
  };
}

function abortError(): Error {
  const error = new Error('The operation was aborted');
  error.name = 'AbortError';
  return error;
}

describe('searchWithFallback', () => {
  test('primary results are returned as is, fallback never runs', async () => {
    const primaryRows = [makeRow('1'), makeRow('2')];
    let fallbackCalls = 0;
    const primary: SearchFn = async () => primaryRows;
    const fallback: SearchFn = async () => {
      fallbackCalls++;
      return [makeRow('3')];
    };

    const results = await searchWithFallback('q', undefined, primary, fallback);

    assert.equal(results, primaryRows);
    assert.equal(fallbackCalls, 0);
  });

  test('empty primary results fall back with the same query and signal', async () => {
    const fallbackRows = [makeRow('9')];
    const controller = new AbortController();
    let seenQuery: string | undefined;
    let seenSignal: AbortSignal | undefined;
    const primary: SearchFn = async () => [];
    const fallback: SearchFn = async (query, signal) => {
      seenQuery = query;
      seenSignal = signal;
      return fallbackRows;
    };

    const results = await searchWithFallback('hello', controller.signal, primary, fallback);

    assert.equal(results, fallbackRows);
    assert.equal(seenQuery, 'hello');
    assert.equal(seenSignal, controller.signal);
  });

  test('non-abort primary error falls back', async () => {
    const fallbackRows = [makeRow('9')];
    const primary: SearchFn = async () => {
      throw new Error('Failed to fetch from iTunes API');
    };
    const fallback: SearchFn = async () => fallbackRows;

    const results = await searchWithFallback('q', undefined, primary, fallback);

    assert.equal(results, fallbackRows);
  });

  test('abort error is rethrown and the fallback never runs', async () => {
    let fallbackCalls = 0;
    const primary: SearchFn = async () => {
      throw abortError();
    };
    const fallback: SearchFn = async () => {
      fallbackCalls++;
      return [makeRow('9')];
    };

    await assert.rejects(
      searchWithFallback('q', undefined, primary, fallback),
      (error: unknown) => error instanceof Error && error.name === 'AbortError',
    );
    assert.equal(fallbackCalls, 0);
  });

  test('axios-style cancellation is treated as an abort', async () => {
    let fallbackCalls = 0;
    const primary: SearchFn = async () => {
      throw Object.assign(new Error('canceled'), { code: 'ERR_CANCELED' });
    };
    const fallback: SearchFn = async () => {
      fallbackCalls++;
      return [];
    };

    await assert.rejects(searchWithFallback('q', undefined, primary, fallback));
    assert.equal(fallbackCalls, 0);
  });

  test('an aborted signal turns any primary error into an abort', async () => {
    const controller = new AbortController();
    controller.abort();
    let fallbackCalls = 0;
    const primary: SearchFn = async () => {
      throw new Error('generic failure');
    };
    const fallback: SearchFn = async () => {
      fallbackCalls++;
      return [];
    };

    await assert.rejects(
      searchWithFallback('q', controller.signal, primary, fallback),
      /generic failure/,
    );
    assert.equal(fallbackCalls, 0);
  });

  test('fallback failure surfaces to the caller', async () => {
    const primary: SearchFn = async () => [];
    const fallback: SearchFn = async () => {
      throw new Error('YTM down');
    };

    await assert.rejects(
      searchWithFallback('q', undefined, primary, fallback),
      /YTM down/,
    );
  });
});
