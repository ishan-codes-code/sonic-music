// --------------------------------------------------------------------------
// Tests for the history-token policy (expiry decode, 7-day refresh rule,
// header selection/fallback, session-currency check).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/auth/utils/historyTokenPolicy.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// Requires node >= 16 (`atob`, also available on Hermes).
//
// NOTE: this suite executes the EXACT predicates the sync flow runs, but
// not the flow wiring itself — historyToken.ts imports SecureStore/axios,
// which do not load under node:test. The wiring is verified by reading
// `src/features/auth/utils/historyToken.ts`.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HISTORY_TOKEN_REFRESH_WINDOW_MS,
  getHistoryTokenExpiryMs,
  isHistoryTokenResponseCurrent,
  isHistoryTokenUsable,
  selectProgressSyncToken,
  shouldRefreshHistoryToken,
} from './historyTokenPolicy';

// Fixed clock so every boundary is deterministic.
const NOW_MS = 1_800_000_000_000;
const NOW_S = NOW_MS / 1000;
const DAY_S = 24 * 60 * 60;

/** Minimal unsigned JWT with the given `exp` claim (seconds). */
function jwtWithExp(exp: unknown): string {
  const payload = Buffer.from(JSON.stringify({ exp })).toString('base64url');
  return `header.${payload}.signature`;
}

describe('refresh window', () => {
  test('is 7 days in ms', () => {
    assert.equal(HISTORY_TOKEN_REFRESH_WINDOW_MS, 7 * 24 * 60 * 60 * 1000);
  });
});

describe('expiry decode', () => {
  test('decodes exp seconds to ms', () => {
    assert.equal(
      getHistoryTokenExpiryMs(jwtWithExp(NOW_S + 30 * DAY_S)),
      NOW_MS + 30 * DAY_S * 1000,
    );
  });

  test('returns null for malformed tokens', () => {
    assert.equal(getHistoryTokenExpiryMs(''), null);
    assert.equal(getHistoryTokenExpiryMs('not-a-jwt'), null);
    assert.equal(getHistoryTokenExpiryMs('only.two'), null);
    assert.equal(getHistoryTokenExpiryMs('a.!!!.c'), null);
    const notJson = `a.${Buffer.from('nope').toString('base64url')}.c`;
    assert.equal(getHistoryTokenExpiryMs(notJson), null);
  });

  test('returns null without a numeric exp claim', () => {
    const noExp = `a.${Buffer.from(JSON.stringify({ sub: 'x' })).toString('base64url')}.c`;
    assert.equal(getHistoryTokenExpiryMs(noExp), null);
    assert.equal(getHistoryTokenExpiryMs(jwtWithExp('tomorrow')), null);
    assert.equal(getHistoryTokenExpiryMs(jwtWithExp(null)), null);
  });
});

describe('refresh rule', () => {
  test('refreshes when no token is stored', () => {
    assert.equal(shouldRefreshHistoryToken(null, NOW_MS), true);
    assert.equal(shouldRefreshHistoryToken('', NOW_MS), true);
  });

  test('refreshes when expiry cannot be decoded', () => {
    assert.equal(shouldRefreshHistoryToken('garbage', NOW_MS), true);
    assert.equal(
      shouldRefreshHistoryToken(jwtWithExp('tomorrow'), NOW_MS),
      true,
    );
  });

  test('refreshes within 7 days of expiry', () => {
    assert.equal(
      shouldRefreshHistoryToken(jwtWithExp(NOW_S + 6 * DAY_S), NOW_MS),
      true,
    );
    assert.equal(
      shouldRefreshHistoryToken(jwtWithExp(NOW_S + DAY_S), NOW_MS),
      true,
    );
    assert.equal(
      shouldRefreshHistoryToken(jwtWithExp(NOW_S - DAY_S), NOW_MS),
      true,
    );
  });

  test('does not refresh a fresh token', () => {
    assert.equal(
      shouldRefreshHistoryToken(jwtWithExp(NOW_S + 30 * DAY_S), NOW_MS),
      false,
    );
    assert.equal(
      shouldRefreshHistoryToken(jwtWithExp(NOW_S + 8 * DAY_S), NOW_MS),
      false,
    );
  });

  test('boundary: exactly 7 days out stays, a ms under refreshes', () => {
    assert.equal(
      shouldRefreshHistoryToken(
        jwtWithExp(NOW_S + 7 * DAY_S),
        NOW_MS,
      ),
      false,
    );
    assert.equal(
      shouldRefreshHistoryToken(
        jwtWithExp(NOW_S + 7 * DAY_S),
        NOW_MS + 1,
      ),
      true,
    );
  });
});

describe('usability', () => {
  test('missing token is unusable', () => {
    assert.equal(isHistoryTokenUsable(null, NOW_MS), false);
    assert.equal(isHistoryTokenUsable('', NOW_MS), false);
  });

  test('fresh token is usable', () => {
    assert.equal(
      isHistoryTokenUsable(jwtWithExp(NOW_S + 30 * DAY_S), NOW_MS),
      true,
    );
  });

  test('expired token is unusable, boundary inclusive', () => {
    assert.equal(
      isHistoryTokenUsable(jwtWithExp(NOW_S - 1), NOW_MS),
      false,
    );
    assert.equal(isHistoryTokenUsable(jwtWithExp(NOW_S), NOW_MS), false);
    assert.equal(
      isHistoryTokenUsable(jwtWithExp(NOW_S + 1), NOW_MS),
      true,
    );
  });

  test('undecodable token is trusted (graceful degradation)', () => {
    assert.equal(isHistoryTokenUsable('garbage', NOW_MS), true);
  });
});

describe('header selection', () => {
  const ACCESS = 'access-token';

  test('usable history token wins over the access token', () => {
    const history = jwtWithExp(NOW_S + 30 * DAY_S);
    assert.equal(selectProgressSyncToken(history, ACCESS, NOW_MS), history);
    assert.equal(selectProgressSyncToken(history, null, NOW_MS), history);
  });

  test('expired history token is never sent — access fallback instead', () => {
    const expired = jwtWithExp(NOW_S - DAY_S);
    assert.equal(selectProgressSyncToken(expired, ACCESS, NOW_MS), ACCESS);
  });

  test('missing history token falls back to the access token', () => {
    assert.equal(selectProgressSyncToken(null, ACCESS, NOW_MS), ACCESS);
  });

  test('no credentials at all clears the header', () => {
    assert.equal(selectProgressSyncToken(null, null, NOW_MS), null);
    const expired = jwtWithExp(NOW_S - DAY_S);
    assert.equal(selectProgressSyncToken(expired, null, NOW_MS), null);
  });
});

describe('session currency', () => {
  test('same generation + same server is current', () => {
    assert.equal(
      isHistoryTokenResponseCurrent(
        { generation: 3, serverUrl: 'https://a.example' },
        { generation: 3, serverUrl: 'https://a.example' },
      ),
      true,
    );
  });

  test('generation bump (server switch) is stale', () => {
    assert.equal(
      isHistoryTokenResponseCurrent(
        { generation: 3, serverUrl: 'https://a.example' },
        { generation: 4, serverUrl: 'https://a.example' },
      ),
      false,
    );
  });

  test('server URL change is stale', () => {
    assert.equal(
      isHistoryTokenResponseCurrent(
        { generation: 3, serverUrl: 'https://a.example' },
        { generation: 3, serverUrl: 'https://b.example' },
      ),
      false,
    );
  });

  test('unset URLs match each other only', () => {
    assert.equal(
      isHistoryTokenResponseCurrent(
        { generation: 3, serverUrl: null },
        { generation: 3, serverUrl: null },
      ),
      true,
    );
    assert.equal(
      isHistoryTokenResponseCurrent(
        { generation: 3, serverUrl: null },
        { generation: 3, serverUrl: 'https://b.example' },
      ),
      false,
    );
  });
});
