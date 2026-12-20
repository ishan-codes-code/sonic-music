# Contract: Admin User Management — **[Implemented]**

Authenticated admin screen (Settings → Users) for approving signup requests and
managing admin roles. Pending users cannot log in until approved. The mobile
app only consumes these endpoints.

Implementation: `src/features/server/api/adminUsersApi.ts`
(`getAdminUsers()`, `performAdminUserAction()`),
`src/features/server/hooks/useAdminUsers.ts`,
`src/features/server/screens/AdminUsersScreen.tsx`, route
`src/app/admin-users.tsx` (admin-guarded root-stack screen, same guard as
the songs/storage routes).

## `GET /admin/users` — **[Implemented]**

- Auth: `Authorization: Bearer <accessToken>` via the shared apiClient
  (token attach, 401 refresh, device ID as usual), 15s timeout.
- Response: an array of `AdminUserEntry`: `{ id: string, name: string,
  email: string, role: "user" | "admin", approved: boolean,
  createdAt: string }`. `createdAt` is display-only (any string is accepted so
  one bad timestamp never rejects the list) — but any other malformed entry
  rejects the whole body as unexpected.
- Errors: 401 → session invalid; 403 → admin access required; 404 → backend
  too old, must be updated; 503 → temporarily unavailable (backend `message`
  when present, else a retry-later fallback); network/timeout → retryable;
  anything else → unexpected.

## `POST /admin/users/:id/<action>` — **[Implemented]**

- Actions: `approve` | `reject` | `make-admin` | `remove-admin`. Auth: same
  Bearer client, 15s timeout, empty `{}` body. The id is `encodeURIComponent`'d
  into the path; an unencodable id is rejected client-side without a request.
- Success: `{ message: string }`, shown inline on the screen (the interceptor
  shows no toast for these endpoints — see `src/api/requestPolicy.ts`). A body
  without a message still counts as success with a per-action fallback, so a
  backend that answers 200 with no body can never turn a success into an error.
- Failure: 400 carries a `message` shown inline; 401/403 as above (403 drops
  the screen into an "Admin access required" state and quietly refreshes the
  current user); 404 → the user is gone (backend `message` when present, else
  a list-will-refresh fallback); timeout/unreachable → retryable message;
  anything else → unexpected.

## Client-side flow

1. The screen loads on every mount (the root-stack route unmounts on leave,
   so visits never reuse a list) and on pull-to-refresh. The list lives in
   memory only — never in React Query, never on disk — so a load or refresh
   failure clears it and shows an error with Retry instead of stale rows.
2. `SectionTabs` split the list: Pending (unapproved non-admins) and Members
   (approved users, plus any admin — an unapproved admin waits here with an
   Approve action). Counts pass only when above 0 (a 0 count would disable the
   tab), and no conditionally applied class sets CSS variables (no `shadow-*`).
3. Approve runs immediately; Reject, Make admin, and Remove admin run behind
   an `AlertDialog` confirm. Reject says it deletes the account; Make admin
   says the person will be able to manage the server, including other admins.
   Actions run one at a time with repeat-tap guards; refresh and retry stay
   blocked until the list is fresh again. The current user gets no Remove
   admin action. Admins carry an Admin badge.
4. EVERY action refetches the list — success or failure — so the screen always
   shows server truth, and each result renders inline exactly once. Leaving is
   always allowed: late results are ignored.
5. Settings shows an admin-only Users row with a pending-count badge when the
   count is above 0, refreshed on every Settings focus; a failed badge load
   hides the badge silently without blocking Settings or toasting. Each focus
   also quietly refreshes the current user, so promotion/demotion updates the
   admin rows without a restart.
