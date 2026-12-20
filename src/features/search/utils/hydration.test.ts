// --------------------------------------------------------------------------
// Tests for the hydration ordering rules: stored values apply only when the
// user has not written first, so a late AsyncStorage read never overwrites
// a newer user write; failed reads leave the slice unhydrated and retryable.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/search/utils/hydration.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyHydratedValue,
  applyUserValue,
  createHydrationState,
} from './hydration';

describe('hydration ordering', () => {
  test('starts unhydrated at the default', () => {
    assert.deepEqual(createHydrationState(false), {
      value: false,
      hydrated: false,
      userTouched: false,
    });
  });

  test('hydration applies the stored value when untouched', () => {
    const next = applyHydratedValue(createHydrationState(false), {
      ok: true,
      value: true,
    });

    assert.equal(next.value, true);
    assert.equal(next.hydrated, true);
    assert.equal(next.userTouched, false);
  });

  test('missing stored value keeps the default but marks hydrated', () => {
    const next = applyHydratedValue(createHydrationState(['a']), {
      ok: true,
      value: undefined,
    });

    assert.deepEqual(next.value, ['a']);
    assert.equal(next.hydrated, true);
  });

  test('user write before hydration wins; late stored value is dropped', () => {
    const touched = applyUserValue(createHydrationState(false), true);
    const next = applyHydratedValue(touched, { ok: true, value: false });

    assert.equal(next.value, true);
    assert.equal(next.hydrated, true);
    assert.equal(next.userTouched, true);
  });

  test('user write after hydration wins', () => {
    const hydrated = applyHydratedValue(createHydrationState(false), {
      ok: true,
      value: false,
    });
    const next = applyUserValue(hydrated, true);

    assert.equal(next.value, true);
    assert.equal(next.hydrated, true);
    assert.equal(next.userTouched, true);
  });

  test('second hydration never revives a stale stored value', () => {
    const once = applyHydratedValue(createHydrationState(false), {
      ok: true,
      value: false,
    });
    const touched = applyUserValue(once, true);
    const twice = applyHydratedValue(touched, { ok: true, value: false });

    assert.equal(twice.value, true);
  });

  test('failed read leaves the state untouched and unhydrated', () => {
    const state = createHydrationState(false);
    const next = applyHydratedValue(state, { ok: false });

    assert.equal(next, state);
    assert.equal(next.hydrated, false);
    assert.equal(next.userTouched, false);
  });

  test('failed read after a user write keeps the user value', () => {
    const touched = applyUserValue(createHydrationState(false), true);
    const next = applyHydratedValue(touched, { ok: false });

    assert.equal(next, touched);
    assert.equal(next.value, true);
    assert.equal(next.hydrated, false);
  });

  test('retry after failure applies on success', () => {
    const failed = applyHydratedValue(createHydrationState(false), {
      ok: false,
    });
    const retried = applyHydratedValue(failed, { ok: true, value: true });

    assert.equal(retried.value, true);
    assert.equal(retried.hydrated, true);
  });
});
