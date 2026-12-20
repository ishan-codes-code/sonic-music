// --------------------------------------------------------------------------
// Tests for the admin users API (Users screen: parsing, filtering, pending
// count, and GET/action error mapping).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/server/api/adminUsersApi.test.js
//
// These files are never imported by app code, so Metro never bundles them.
//
// NOTE: useAdminUsers itself has no coverage here — it imports expo-router,
// zustand stores, and (via apiClient) SecureStore, none of which load under
// node:test, and this repo deliberately has no component-test framework (see
// docs/TOOLING.md). One-at-a-time actions, confirm gating, refetch-after-
// every-action, and leave-mid-action are therefore verified by reading the
// hook, not by tests.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_USERS_ACTION_TIMEOUT_MS,
  ADMIN_USERS_GET_TIMEOUT_MS,
  defaultAdminUserActionMessage,
  getAdminUsers,
  memberAdminUsers,
  parseAdminUserActionMessage,
  parseAdminUserEntry,
  parseAdminUsersList,
  pendingAdminUserCount,
  pendingAdminUsers,
  performAdminUserAction,
  type AdminUserEntry,
  type AdminUsersHttpClient,
} from './adminUsersApi';

function makeUser(overrides?: Partial<AdminUserEntry>): AdminUserEntry {
  return {
    id: 'user-1',
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    role: 'user',
    approved: true,
    createdAt: '2026-11-20T12:00:00.000Z',
    ...overrides,
  };
}

function httpError(status: number, data?: unknown): unknown {
  return { response: { status, data: data ?? {} }, message: `HTTP ${status}` };
}

function networkError(): unknown {
  return { request: {}, message: 'Network Error' };
}

function timeoutError(): unknown {
  return { code: 'ECONNABORTED', message: 'timeout of 15000ms exceeded' };
}

function stubClient(impl: {
  get?: (url: string, config?: { timeout?: number }) => Promise<unknown>;
  post?: (
    url: string,
    body: unknown,
    config?: { timeout?: number },
  ) => Promise<unknown>;
}): AdminUsersHttpClient {
  return {
    get: (url, config) =>
      (impl.get
        ? impl.get(url, config)
        : Promise.reject(new Error('unexpected GET'))) as Promise<{
        data: never;
      }>,
    post: (url, body, config) =>
      (impl.post
        ? impl.post(url, body, config)
        : Promise.reject(new Error('unexpected POST'))) as Promise<{
        data: never;
      }>,
  };
}

describe('parseAdminUserEntry', () => {
  test('accepts a valid entry', () => {
    assert.deepEqual(parseAdminUserEntry(makeUser()), makeUser());
  });

  test('rejects missing/blank id, name, or email', () => {
    assert.equal(parseAdminUserEntry(makeUser({ id: '' })), null);
    assert.equal(parseAdminUserEntry(makeUser({ name: '' })), null);
    assert.equal(parseAdminUserEntry(makeUser({ email: '' })), null);
    assert.equal(parseAdminUserEntry({ ...makeUser(), id: 42 }), null);
  });

  test('rejects unknown roles and non-boolean approval', () => {
    assert.equal(
      parseAdminUserEntry({ ...makeUser(), role: 'owner' }),
      null,
    );
    assert.equal(parseAdminUserEntry({ ...makeUser(), role: null }), null);
    assert.equal(
      parseAdminUserEntry({ ...makeUser(), approved: 'yes' }),
      null,
    );
  });

  test('accepts any createdAt string, rejects non-strings', () => {
    assert.notEqual(
      parseAdminUserEntry(makeUser({ createdAt: 'not-a-date' })),
      null,
    );
    assert.equal(parseAdminUserEntry({ ...makeUser(), createdAt: null }), null);
    assert.equal(parseAdminUserEntry({ ...makeUser(), createdAt: 42 }), null);
  });

  test('rejects null, arrays, and non-objects', () => {
    assert.equal(parseAdminUserEntry(null), null);
    assert.equal(parseAdminUserEntry([]), null);
    assert.equal(parseAdminUserEntry('user-1'), null);
    assert.equal(parseAdminUserEntry(undefined), null);
  });
});

describe('parseAdminUsersList', () => {
  test('accepts an array (empty included)', () => {
    const users = [makeUser(), makeUser({ id: 'user-2' })];
    assert.deepEqual(parseAdminUsersList(users), users);
    assert.deepEqual(parseAdminUsersList([]), []);
  });

  test('rejects non-arrays and lists with one bad entry', () => {
    assert.equal(parseAdminUsersList(null), null);
    assert.equal(parseAdminUsersList({}), null);
    assert.equal(
      parseAdminUsersList([makeUser(), { ...makeUser(), id: '' }]),
      null,
    );
  });
});

describe('action messages', () => {
  test('reads the server message (string or validator array)', () => {
    assert.equal(
      parseAdminUserActionMessage({ message: 'Approved.' }),
      'Approved.',
    );
    assert.equal(
      parseAdminUserActionMessage({ message: ['First.', 'Second.'] }),
      'First.',
    );
  });

  test('missing/empty/malformed bodies fall back (success still counts)', () => {
    assert.equal(parseAdminUserActionMessage({}), null);
    assert.equal(parseAdminUserActionMessage({ message: '' }), null);
    assert.equal(parseAdminUserActionMessage(null), null);
    assert.equal(parseAdminUserActionMessage([]), null);
  });

  test('every action has a fallback success message', () => {
    assert.equal(defaultAdminUserActionMessage('approve'), 'User approved.');
    assert.equal(defaultAdminUserActionMessage('reject'), 'User rejected.');
    assert.equal(
      defaultAdminUserActionMessage('make-admin'),
      'User is now an admin.',
    );
    assert.equal(
      defaultAdminUserActionMessage('remove-admin'),
      'Admin access removed.',
    );
  });
});

describe('filtering + pending count', () => {
  const pendingUser = makeUser({ id: 'p1', approved: false });
  const approvedUser = makeUser({ id: 'm1', approved: true });
  const approvedAdmin = makeUser({ id: 'm2', approved: true, role: 'admin' });
  const unapprovedAdmin = makeUser({
    id: 'm3',
    approved: false,
    role: 'admin',
  });
  const users = [pendingUser, approvedUser, approvedAdmin, unapprovedAdmin];

  test('pending holds unapproved non-admins only', () => {
    assert.deepEqual(pendingAdminUsers(users), [pendingUser]);
  });

  test('members holds approved users plus any admin', () => {
    assert.deepEqual(memberAdminUsers(users), [
      approvedUser,
      approvedAdmin,
      unapprovedAdmin,
    ]);
  });

  test('every user lands in exactly one tab', () => {
    const pending = pendingAdminUsers(users);
    const members = memberAdminUsers(users);
    assert.equal(pending.length + members.length, users.length);
    for (const user of users) {
      const inPending = pending.some((entry) => entry.id === user.id);
      const inMembers = members.some((entry) => entry.id === user.id);
      assert.equal(inPending !== inMembers, true);
    }
  });

  test('pending count matches the pending tab', () => {
    assert.equal(pendingAdminUserCount(users), 1);
    assert.equal(pendingAdminUserCount([]), 0);
    assert.equal(
      pendingAdminUserCount([approvedUser, approvedAdmin, unapprovedAdmin]),
      0,
    );
  });
});

describe('getAdminUsers', () => {
  test('GETs /admin/users with a bounded timeout', async () => {
    const seen: { url?: string; timeout?: number } = {};
    const result = await getAdminUsers(
      stubClient({
        get: (url, config) => {
          seen.url = url;
          seen.timeout = config?.timeout;
          return Promise.resolve({ data: [makeUser()] });
        },
      }),
    );
    assert.equal(seen.url, '/admin/users');
    assert.equal(seen.timeout, ADMIN_USERS_GET_TIMEOUT_MS);
    assert.equal(result.ok, true);
    assert.deepEqual(result.ok ? result.users : null, [makeUser()]);
  });

  test('maps 401/403/404 to session/admin/outdated states', async () => {
    const unauthorized = await getAdminUsers(
      stubClient({
        get: () => Promise.reject(httpError(401, { message: 'Unauthorized' })),
      }),
    );
    assert.equal(unauthorized.ok, false);
    assert.equal(unauthorized.ok ? null : unauthorized.code, 'unauthorized');

    const forbidden = await getAdminUsers(
      stubClient({
        get: () => Promise.reject(httpError(403, { message: 'Forbidden' })),
      }),
    );
    assert.equal(forbidden.ok, false);
    assert.equal(forbidden.ok ? null : forbidden.code, 'forbidden');
    assert.match(
      forbidden.ok ? '' : forbidden.message,
      /^Admin access required/,
    );

    const outdated = await getAdminUsers(
      stubClient({
        get: () =>
          Promise.reject(httpError(404, { message: 'Cannot GET /admin/users' })),
      }),
    );
    assert.equal(outdated.ok, false);
    assert.equal(outdated.ok ? null : outdated.code, 'outdated');
  });

  test('maps 503, other statuses, network, timeout, and bad shapes', async () => {
    const withMessage = await getAdminUsers(
      stubClient({
        get: () => Promise.reject(httpError(503, { message: 'Draining' })),
      }),
    );
    assert.equal(withMessage.ok, false);
    assert.equal(withMessage.ok ? null : withMessage.code, 'unavailable');
    assert.equal(withMessage.ok ? null : withMessage.message, 'Draining');

    const bare = await getAdminUsers(
      stubClient({ get: () => Promise.reject(httpError(503, {})) }),
    );
    assert.equal(bare.ok, false);
    assert.equal(bare.ok ? null : bare.code, 'unavailable');

    const unexpected = await getAdminUsers(
      stubClient({
        get: () => Promise.reject(httpError(500, { message: 'Boom' })),
      }),
    );
    assert.equal(unexpected.ok, false);
    assert.equal(unexpected.ok ? null : unexpected.code, 'unexpected');
    assert.equal(unexpected.ok ? null : unexpected.message, 'Boom');

    const unreachable = await getAdminUsers(
      stubClient({ get: () => Promise.reject(networkError()) }),
    );
    assert.equal(unreachable.ok, false);
    assert.equal(unreachable.ok ? null : unreachable.code, 'unreachable');

    const timedOut = await getAdminUsers(
      stubClient({ get: () => Promise.reject(timeoutError()) }),
    );
    assert.equal(timedOut.ok, false);
    assert.equal(timedOut.ok ? null : timedOut.code, 'timeout');

    const malformed = await getAdminUsers(
      stubClient({ get: () => Promise.resolve({ data: { users: [] } }) }),
    );
    assert.equal(malformed.ok, false);
    assert.equal(malformed.ok ? null : malformed.code, 'unexpected');
  });
});

describe('performAdminUserAction', () => {
  test('POSTs the encoded id + action with a bounded timeout', async () => {
    const seen: { url?: string; body?: unknown; timeout?: number } = {};
    const result = await performAdminUserAction(
      stubClient({
        post: (url, body, config) => {
          seen.url = url;
          seen.body = body;
          seen.timeout = config?.timeout;
          return Promise.resolve({ data: { message: 'User approved.' } });
        },
      }),
      'user 1/x',
      'approve',
    );
    assert.equal(seen.url, '/admin/users/user%201%2Fx/approve');
    assert.deepEqual(seen.body, {});
    assert.equal(seen.timeout, ADMIN_USERS_ACTION_TIMEOUT_MS);
    assert.deepEqual(result, { ok: true, message: 'User approved.' });
  });

  test('a body without a message falls back per action', async () => {
    const result = await performAdminUserAction(
      stubClient({ post: () => Promise.resolve({ data: {} }) }),
      'user-1',
      'make-admin',
    );
    assert.deepEqual(result, { ok: true, message: 'User is now an admin.' });
  });

  test('maps 400/401/403/404 to rejected/session/admin/not-found', async () => {
    const rejected = await performAdminUserAction(
      stubClient({
        post: () =>
          Promise.reject(httpError(400, { message: 'Already approved.' })),
      }),
      'user-1',
      'approve',
    );
    assert.deepEqual(rejected, {
      ok: false,
      code: 'rejected',
      message: 'Already approved.',
    });

    const unauthorized = await performAdminUserAction(
      stubClient({
        post: () => Promise.reject(httpError(401, { message: 'Unauthorized' })),
      }),
      'user-1',
      'reject',
    );
    assert.equal(unauthorized.ok, false);
    assert.equal(unauthorized.ok ? null : unauthorized.code, 'unauthorized');

    const forbidden = await performAdminUserAction(
      stubClient({
        post: () => Promise.reject(httpError(403, { message: 'Forbidden' })),
      }),
      'user-1',
      'make-admin',
    );
    assert.equal(forbidden.ok, false);
    assert.equal(forbidden.ok ? null : forbidden.code, 'forbidden');
    assert.match(
      forbidden.ok ? '' : forbidden.message,
      /^Admin access required/,
    );

    const notFound = await performAdminUserAction(
      stubClient({
        post: () =>
          Promise.reject(httpError(404, { message: 'User not found.' })),
      }),
      'user-1',
      'remove-admin',
    );
    assert.deepEqual(notFound, {
      ok: false,
      code: 'not-found',
      message: 'User not found.',
    });
  });

  test('maps other statuses, network, and timeout', async () => {
    const unexpected = await performAdminUserAction(
      stubClient({
        post: () => Promise.reject(httpError(500, { message: 'Boom' })),
      }),
      'user-1',
      'approve',
    );
    assert.deepEqual(unexpected, {
      ok: false,
      code: 'unexpected',
      message: 'Boom',
    });

    const unreachable = await performAdminUserAction(
      stubClient({ post: () => Promise.reject(networkError()) }),
      'user-1',
      'approve',
    );
    assert.equal(unreachable.ok, false);
    assert.equal(unreachable.ok ? null : unreachable.code, 'unreachable');

    const timedOut = await performAdminUserAction(
      stubClient({ post: () => Promise.reject(timeoutError()) }),
      'user-1',
      'approve',
    );
    assert.equal(timedOut.ok, false);
    assert.equal(timedOut.ok ? null : timedOut.code, 'timeout');
  });
});
