// --------------------------------------------------------------------------
// Tests for getSkipNextState (the exact next-disabled rule: real next item,
// repeat modes, radio refill states, empty queue) and getSkipPreviousState
// (real previous item, queue-repeat wrap at the head, empty queue).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/playback/utils/skipAvailability.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getSkipNextState, getSkipPreviousState } from './skipAvailability';

const base = {
  queueLength: 5,
  repeatMode: 'off',
  queueType: 'manual',
  smartTracks: [],
} as const;

describe('getSkipNextState', () => {
  test('mid-queue is enabled', () => {
    assert.equal(
      getSkipNextState({ ...base, activeIndex: 1 }),
      'enabled',
    );
  });

  test('end of queue with repeat off and no radio is disabled', () => {
    assert.equal(
      getSkipNextState({ ...base, activeIndex: 4 }),
      'disabled',
    );
  });

  test('any repeat mode keeps the end alive', () => {
    for (const repeatMode of ['queue', 'track', 'once'] as const) {
      assert.equal(
        getSkipNextState({ ...base, activeIndex: 4, repeatMode }),
        'enabled',
      );
    }
  });

  test('radio refill in flight shows loading at the end', () => {
    assert.equal(
      getSkipNextState({
        ...base,
        activeIndex: 4,
        queueType: 'radio',
        smartTracks: [{ status: 'resolving' }, { status: 'failed' }],
      }),
      'loading',
    );
    assert.equal(
      getSkipNextState({
        ...base,
        activeIndex: 4,
        queueType: 'radio',
        smartTracks: [{ status: 'enriching' }],
      }),
      'loading',
    );
  });

  test('radio with only resolved tracks awaiting append is enabled', () => {
    assert.equal(
      getSkipNextState({
        ...base,
        activeIndex: 4,
        queueType: 'radio',
        smartTracks: [{ status: 'ready' }, { status: 'failed' }],
      }),
      'enabled',
    );
  });

  test('list with waiting/resolving/inserting entries shows loading at the end', () => {
    for (const status of ['waiting', 'resolving', 'inserting'] as const) {
      assert.equal(
        getSkipNextState({
          ...base,
          activeIndex: 4,
          queueType: 'list',
          listEntries: [{ status }, { status: 'failed' }],
        }),
        'loading',
      );
    }
  });

  test('list with only ready/failed entries is disabled at the end', () => {
    assert.equal(
      getSkipNextState({
        ...base,
        activeIndex: 4,
        queueType: 'list',
        listEntries: [{ status: 'ready' }, { status: 'failed' }],
      }),
      'disabled',
    );
    assert.equal(
      getSkipNextState({
        ...base,
        activeIndex: 4,
        queueType: 'list',
        listEntries: [],
      }),
      'disabled',
    );
  });

  test('radio with failed-only or no tracks is disabled at the end', () => {
    assert.equal(
      getSkipNextState({
        ...base,
        activeIndex: 4,
        queueType: 'radio',
        smartTracks: [{ status: 'failed' }],
      }),
      'disabled',
    );
    assert.equal(
      getSkipNextState({
        ...base,
        activeIndex: 4,
        queueType: 'radio',
        smartTracks: [],
      }),
      'disabled',
    );
  });

  test('empty queue is disabled', () => {
    assert.equal(
      getSkipNextState({ ...base, queueLength: 0, activeIndex: null }),
      'disabled',
    );
  });

  test('null active index with items is treated as before-the-head', () => {
    assert.equal(
      getSkipNextState({ ...base, activeIndex: null }),
      'enabled',
    );
  });
});

const prevBase = {
  queueLength: 5,
  repeatMode: 'off',
} as const;

describe('getSkipPreviousState', () => {
  test('mid-queue is enabled', () => {
    assert.equal(
      getSkipPreviousState({ ...prevBase, activeIndex: 2 }),
      'enabled',
    );
  });

  test('head of queue with repeat off is disabled', () => {
    assert.equal(
      getSkipPreviousState({ ...prevBase, activeIndex: 0 }),
      'disabled',
    );
  });

  test('queue repeat wraps the head when a tail exists', () => {
    assert.equal(
      getSkipPreviousState({
        ...prevBase,
        activeIndex: 0,
        repeatMode: 'queue',
      }),
      'enabled',
    );
  });

  test('single item with queue repeat is disabled at the head', () => {
    assert.equal(
      getSkipPreviousState({
        queueLength: 1,
        repeatMode: 'queue',
        activeIndex: 0,
      }),
      'disabled',
    );
  });

  test('track and once repeat do not enable previous at the head', () => {
    for (const repeatMode of ['track', 'once'] as const) {
      assert.equal(
        getSkipPreviousState({ ...prevBase, activeIndex: 0, repeatMode }),
        'disabled',
      );
    }
  });

  test('empty queue is disabled', () => {
    assert.equal(
      getSkipPreviousState({
        ...prevBase,
        queueLength: 0,
        activeIndex: null,
      }),
      'disabled',
    );
  });
});
