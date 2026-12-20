// --------------------------------------------------------------------------
// Admin users API (authenticated Users screen).
//
// Bearer-authenticated through the shared apiClient, which callers INJECT:
// this module must never import apiClient, SecureStore, or any native module
// itself, so it stays dependency-free and runnable under node:test (same
// discipline as adminSongsApi). Contract: docs/contracts/admin-users.md.
// --------------------------------------------------------------------------

export type AdminUserRole = 'user' | 'admin';

export interface AdminUserEntry {
  id: string;
  name: string;
  email: string;
  role: AdminUserRole;
  approved: boolean;
  createdAt: string;
}

export type AdminUserAction = 'approve' | 'reject' | 'make-admin' | 'remove-admin';

/** Minimal authenticated HTTP surface (axios-compatible). */
export interface AdminUsersHttpClient {
  get<T>(url: string, config?: { timeout?: number }): Promise<{ data: T }>;
  post<T>(
    url: string,
    body: unknown,
    config?: { timeout?: number },
  ): Promise<{ data: T }>;
}

// The shared client defaults to 5 minutes; admin calls fail faster so the
// list stays usable and actions resolve promptly.
export const ADMIN_USERS_GET_TIMEOUT_MS = 15_000;
export const ADMIN_USERS_ACTION_TIMEOUT_MS = 15_000;

// --------------------------------------------------------------------------
// Parsing
// --------------------------------------------------------------------------

export function parseAdminUserEntry(data: unknown): AdminUserEntry | null {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return null;
  }
  const record = data as {
    id?: unknown;
    name?: unknown;
    email?: unknown;
    role?: unknown;
    approved?: unknown;
    createdAt?: unknown;
  };
  if (typeof record.id !== 'string' || !record.id) {
    return null;
  }
  if (typeof record.name !== 'string' || !record.name) {
    return null;
  }
  if (typeof record.email !== 'string' || !record.email) {
    return null;
  }
  if (record.role !== 'user' && record.role !== 'admin') {
    return null;
  }
  if (typeof record.approved !== 'boolean') {
    return null;
  }
  // createdAt is display-only: accept any string so one bad timestamp never
  // rejects the whole list.
  if (typeof record.createdAt !== 'string') {
    return null;
  }
  return {
    id: record.id,
    name: record.name,
    email: record.email,
    role: record.role,
    approved: record.approved,
    createdAt: record.createdAt,
  };
}

export function parseAdminUsersList(data: unknown): AdminUserEntry[] | null {
  if (!Array.isArray(data)) {
    return null;
  }
  const users: AdminUserEntry[] = [];
  for (const entry of data) {
    const parsed = parseAdminUserEntry(entry);
    if (!parsed) {
      return null;
    }
    users.push(parsed);
  }
  return users;
}

/**
 * Action success bodies carry the message to show (`{ message }`). A missing
 * or malformed body still counts as success — the caller falls back to a
 * per-action default — so a backend that answers 200 with no body can never
 * turn a success into an error.
 */
export function parseAdminUserActionMessage(data: unknown): string | null {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return null;
  }
  const message = (data as { message?: unknown }).message;
  if (typeof message === 'string' && message) {
    return message;
  }
  if (
    Array.isArray(message) &&
    message.length > 0 &&
    typeof message[0] === 'string'
  ) {
    return message[0];
  }
  return null;
}

/** Fallback success text per action, used only when the body has no message. */
export function defaultAdminUserActionMessage(action: AdminUserAction): string {
  switch (action) {
    case 'approve':
      return 'User approved.';
    case 'reject':
      return 'User rejected.';
    case 'make-admin':
      return 'User is now an admin.';
    case 'remove-admin':
      return 'Admin access removed.';
  }
}

// --------------------------------------------------------------------------
// GET /admin/users
// --------------------------------------------------------------------------

export type AdminUsersLoadResult =
  | { ok: true; users: AdminUserEntry[] }
  | {
      ok: false;
      code:
        | 'unauthorized'
        | 'forbidden'
        | 'outdated'
        | 'unavailable'
        | 'unreachable'
        | 'timeout'
        | 'unexpected';
      message: string;
    };

export async function getAdminUsers(
  client: AdminUsersHttpClient,
): Promise<AdminUsersLoadResult> {
  try {
    const { data } = await client.get<unknown>('/admin/users', {
      timeout: ADMIN_USERS_GET_TIMEOUT_MS,
    });
    const users = parseAdminUsersList(data);
    if (!users) {
      return {
        ok: false,
        code: 'unexpected',
        message:
          'The server gave an unexpected response. Make sure it is a Sonic backend and try again.',
      };
    }
    return { ok: true, users };
  } catch (error) {
    const status = responseStatus(error);
    if (status === 401) {
      return {
        ok: false,
        code: 'unauthorized',
        message: 'Your session is no longer valid. Sign in again to continue.',
      };
    }
    if (status === 403) {
      return {
        ok: false,
        code: 'forbidden',
        message:
          'Admin access required to manage users. Sign in with an admin account.',
      };
    }
    if (status === 404) {
      return {
        ok: false,
        code: 'outdated',
        message:
          'This backend is too old to manage users. Ask your server administrator to update it.',
      };
    }
    if (status === 503) {
      return {
        ok: false,
        code: 'unavailable',
        message:
          responseMessage(error) ??
          'The server is temporarily unavailable. Please try again later.',
      };
    }
    if (status !== null) {
      return {
        ok: false,
        code: 'unexpected',
        message:
          responseMessage(error) ??
          'The server gave an unexpected response. Try again.',
      };
    }
    if (isTimeoutError(error)) {
      return {
        ok: false,
        code: 'timeout',
        message: 'The server took too long to respond. Try again.',
      };
    }
    return {
      ok: false,
      code: 'unreachable',
      message:
        "Couldn't reach the server. Check that the backend is running and try again.",
    };
  }
}

// --------------------------------------------------------------------------
// POST /admin/users/:id/<action>
// --------------------------------------------------------------------------

export type AdminUsersActionResult =
  | { ok: true; message: string }
  | {
      ok: false;
      code:
        | 'rejected'
        | 'unauthorized'
        | 'forbidden'
        | 'not-found'
        | 'unreachable'
        | 'timeout'
        | 'unexpected';
      message: string;
    };

export async function performAdminUserAction(
  client: AdminUsersHttpClient,
  id: string,
  action: AdminUserAction,
): Promise<AdminUsersActionResult> {
  let path: string;
  try {
    path = `/admin/users/${encodeURIComponent(id)}/${action}`;
  } catch {
    return { ok: false, code: 'rejected', message: 'Invalid user id.' };
  }
  try {
    const { data } = await client.post<unknown>(
      path,
      {},
      { timeout: ADMIN_USERS_ACTION_TIMEOUT_MS },
    );
    return {
      ok: true,
      message: parseAdminUserActionMessage(data) ?? defaultAdminUserActionMessage(action),
    };
  } catch (error) {
    const status = responseStatus(error);
    if (status === 400) {
      return {
        ok: false,
        code: 'rejected',
        message: responseMessage(error) ?? 'The server rejected this action.',
      };
    }
    if (status === 401) {
      return {
        ok: false,
        code: 'unauthorized',
        message: 'Your session is no longer valid. Sign in again to continue.',
      };
    }
    if (status === 403) {
      return {
        ok: false,
        code: 'forbidden',
        message:
          'Admin access required to manage users. Sign in with an admin account.',
      };
    }
    if (status === 404) {
      return {
        ok: false,
        code: 'not-found',
        message:
          responseMessage(error) ??
          'That user no longer exists. The list will refresh.',
      };
    }
    if (status !== null) {
      return {
        ok: false,
        code: 'unexpected',
        message:
          responseMessage(error) ??
          'The server gave an unexpected response. Try again.',
      };
    }
    if (isTimeoutError(error)) {
      return {
        ok: false,
        code: 'timeout',
        message: 'The server took too long to respond. Try again.',
      };
    }
    return {
      ok: false,
      code: 'unreachable',
      message:
        "Couldn't reach the server. Check that the backend is running and try again.",
    };
  }
}

// --------------------------------------------------------------------------
// Filtering (pure, tested)
// --------------------------------------------------------------------------

/**
 * Pending tab: unapproved non-admins. An unapproved admin is NOT pending —
 * they already hold the role, so they wait in Members with an Approve action.
 */
export function pendingAdminUsers(users: AdminUserEntry[]): AdminUserEntry[] {
  return users.filter((user) => !user.approved && user.role !== 'admin');
}

/** Members tab: every approved user, plus any admin (approved or not). */
export function memberAdminUsers(users: AdminUserEntry[]): AdminUserEntry[] {
  return users.filter((user) => user.approved || user.role === 'admin');
}

/** Settings badge value: the pending count (shown only when above 0). */
export function pendingAdminUserCount(users: AdminUserEntry[]): number {
  return pendingAdminUsers(users).length;
}

// --------------------------------------------------------------------------
// Error-shape helpers (axios-compatible, no axios import)
// --------------------------------------------------------------------------

function responseStatus(error: unknown): number | null {
  if (error !== null && typeof error === 'object' && 'response' in error) {
    const response = (error as { response?: { status?: unknown } }).response;
    if (response !== null && typeof response === 'object') {
      const status = (response as { status?: unknown }).status;
      if (typeof status === 'number') {
        return status;
      }
    }
  }
  return null;
}

function responseMessage(error: unknown): string | null {
  if (error !== null && typeof error === 'object' && 'response' in error) {
    const response = (error as { response?: { data?: unknown } }).response;
    if (response !== null && typeof response === 'object') {
      const data = (response as { data?: unknown }).data;
      if (data !== null && typeof data === 'object') {
        const message = (data as { message?: unknown }).message;
        if (typeof message === 'string' && message) {
          return message;
        }
        if (
          Array.isArray(message) &&
          message.length > 0 &&
          typeof message[0] === 'string'
        ) {
          return message[0];
        }
      }
    }
  }
  return null;
}

function isTimeoutError(error: unknown): boolean {
  if (error === null || typeof error !== 'object') {
    return false;
  }
  const record = error as { code?: unknown; message?: unknown };
  if (record.code === 'ECONNABORTED') {
    return true;
  }
  return (
    typeof record.message === 'string' && /timeout/i.test(record.message)
  );
}
