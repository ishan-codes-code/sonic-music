// --------------------------------------------------------------------------
// Tests for the pending admin-setup token (memory-only wizard → signup
// handoff: server binding, reads, and clearing).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/auth/utils/pendingAdminToken.test.js
//
// These files are never imported by app code, so Metro never bundles them.
//
// NOTE: this suite covers the store itself. Its wiring — set on wizard
// completion, peeked by the create-admin route, cleared after signup, on
// leaving the flow, and on server change — is verified by reading
// `useSetupWizard.ts`, `create-admin.tsx`, `useSignup.ts`, and
// `serverStore.ts`.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearPendingAdminToken,
  peekPendingAdminToken,
  peekPendingAdminTokenServerUrl,
  setPendingAdminToken,
} from './pendingAdminToken';

const SERVER_A = 'https://sonic-a.example.com';
const SERVER_B = 'https://sonic-b.example.com';

describe('pending admin token', () => {
  test('reads back on the issuing server', () => {
    clearPendingAdminToken();
    setPendingAdminToken('tok-123', SERVER_A);
    assert.equal(peekPendingAdminToken(SERVER_A), 'tok-123');
    assert.equal(peekPendingAdminTokenServerUrl(), SERVER_A);
    clearPendingAdminToken();
  });

  test('is unreadable on a different server or with no server', () => {
    clearPendingAdminToken();
    setPendingAdminToken('tok-123', SERVER_A);
    assert.equal(peekPendingAdminToken(SERVER_B), null);
    assert.equal(peekPendingAdminToken(null), null);
    // Failed reads do not consume the token.
    assert.equal(peekPendingAdminToken(SERVER_A), 'tok-123');
    clearPendingAdminToken();
  });

  test('reads null when nothing is pending', () => {
    clearPendingAdminToken();
    assert.equal(peekPendingAdminToken(SERVER_A), null);
    assert.equal(peekPendingAdminTokenServerUrl(), null);
  });

  test('clearing drops the token (post-signup, flow leave, server change)', () => {
    clearPendingAdminToken();
    setPendingAdminToken('tok-123', SERVER_A);
    clearPendingAdminToken();
    assert.equal(peekPendingAdminToken(SERVER_A), null);
    assert.equal(peekPendingAdminTokenServerUrl(), null);
    // Clearing an empty store is safe.
    clearPendingAdminToken();
    assert.equal(peekPendingAdminToken(SERVER_A), null);
  });

  test('a new token replaces the previous one (rebound to its server)', () => {
    clearPendingAdminToken();
    setPendingAdminToken('tok-old', SERVER_A);
    setPendingAdminToken('tok-new', SERVER_B);
    assert.equal(peekPendingAdminToken(SERVER_A), null);
    assert.equal(peekPendingAdminToken(SERVER_B), 'tok-new');
    clearPendingAdminToken();
  });
});
