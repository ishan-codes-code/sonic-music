# API Contracts

Contracts are documented ONLY from what the frontend implementation proves, plus backend facts
verified with the project owner. Labels:

- **[Confirmed]** — request/response shape is pinned by client types or client parsing code.
- **[Partial]** — the call is confirmed but some fields are untyped (`r.data` passthrough) or built natively.
- **[Proposed]** — does not exist in the client; needed for planned work. Do not implement against it
  until the backend confirms the shape.

Files:

- `authentication.md` — signup/login/refresh/logout/me, token + device-ID headers, 401 behavior.
- `playback.md` — song play, job polling, listening events, progress sync, recommendations.
- `library-search.md` — playlists, history, backend song search, plus third-party (iTunes/RSS) notes.
- `server-health.md` — **[Implemented]** `/health` validation + first-launch routing for self-hosted servers.
- `backend-setup.md` — **[Implemented]** first-launch setup wizard endpoints (`/setup/status`, `/setup/config`) + readiness poll.
- `admin-storage.md` — **[Implemented]** admin storage settings (`GET`/`POST /admin/storage`, `role` on `/auth/me`) + same-server restart flow.
- `admin-songs.md` — **[Implemented]** admin song files (`GET /admin/songs`, `DELETE /admin/songs/:youtubeId`) + local search/sort/delete flow.
- `admin-users.md` — **[Implemented]** admin user management (`GET /admin/users`, `POST /admin/users/:id/<action>`) + Pending/Members flow.

Global rules (all backend calls, confirmed in `src/api/apiClient.ts` + `src/api/requestPolicy.ts`):

- Base URL is runtime-configurable: persisted on-device, validated via `/health` before saving, and switchable in Settings. There is no build-time seed — with no stored URL the app goes to server setup (see `docs/SELF_HOST_IMPACT.md`).
- Every request carries `x-device-id` (SecureStore `sonic_device_id`) and, when a token is stored,
  `Authorization: Bearer <accessToken>`. Timeout is 300s.
- Errors: message lives in `response.data.message` (string or string array; first element wins) or
  `response.data.error`. Mutations and 5xx surface a global toast — except the screens that render
  errors inline (`/auth/login`, `/auth/signup`, `/admin/users`), which skip both toasts so each
  message shows exactly once; other GET failures are silent at this layer.
- 401: one automatic refresh (`POST /auth/refresh`) + single retry; concurrent 401s queue behind the refresh.
  If the server rejects the refresh, tokens are cleared and the session resets to `unauthenticated`;
  a network-level refresh failure (no response) preserves the session instead. `/auth/login` 401s
  skip the refresh entirely (login carries no session yet) so the server's error reaches the screen.
