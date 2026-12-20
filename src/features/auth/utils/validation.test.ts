// --------------------------------------------------------------------------
// Tests for signup form validation + payload building (setup-token rules).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/auth/utils/validation.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSignupPayload,
  validateSetupToken,
} from './validation';

describe('validateSetupToken', () => {
  test('a shown-but-blank token is an error, never a silent normal signup', () => {
    assert.equal(typeof validateSetupToken(''), 'string');
    assert.equal(typeof validateSetupToken('   '), 'string');
  });

  test('a non-blank token passes (surrounding whitespace is tolerated)', () => {
    assert.equal(validateSetupToken('tok-123'), null);
    assert.equal(validateSetupToken('  tok-123  '), null);
  });
});

describe('buildSignupPayload', () => {
  test('hidden token field omits setupToken entirely', () => {
    const payload = buildSignupPayload({
      name: 'Ada',
      email: 'ada@example.com',
      password: 'password123',
      tokenVisible: false,
      setupToken: 'stale-value',
    });
    assert.equal('setupToken' in payload, false);
    assert.deepEqual(payload, {
      name: 'Ada',
      email: 'ada@example.com',
      password: 'password123',
    });
  });

  test('shown token field includes the trimmed token', () => {
    const payload = buildSignupPayload({
      name: 'Ada',
      email: 'ada@example.com',
      password: 'password123',
      tokenVisible: true,
      setupToken: '  tok-123  ',
    });
    assert.equal(payload.setupToken, 'tok-123');
  });

  test('trims name/email and lowercases email; password is untouched', () => {
    const payload = buildSignupPayload({
      name: '  Ada Lovelace  ',
      email: '  ADA@Example.COM  ',
      password: '  PaddedSecret  ',
      tokenVisible: false,
      setupToken: '',
    });
    assert.equal(payload.name, 'Ada Lovelace');
    assert.equal(payload.email, 'ada@example.com');
    assert.equal(payload.password, '  PaddedSecret  ');
  });
});
