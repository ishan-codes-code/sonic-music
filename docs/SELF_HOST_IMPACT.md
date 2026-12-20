# Self-Host Migration — Status

Rewritten 2026-12-20 from the current source (`src/features/server/`,
`src/api/apiClient.ts`, `src/app/_layout.tsx`). The runtime-server migration
is **implemented**: persisted server URL, `/health` validation, first-launch
setup screen + backend setup wizard, sequenced retry-safe server switching
(every step idempotent; a late-step failure can leave a partial-reset state —
see §3), and admin screens. Remaining gaps: QR server entry (not built), and deployment-owned
hosts that stay fixed by design (share/universal-link host, version-config
URL, Expo updates URL — see §2 rows 5, 9, 11, 12).

Decisions: ADR 0001 (runtime URL), ADR 0002 (switch reset), ADR 0003
(playback across switches) in `docs/decisions/`. Backend contracts:
`docs/contracts/server-health.md` and `docs/contracts/backend-setup.md`.
The original rationale audit is `docs/ARCHITECTURE_AUDIT.md` §7 (historical;
its "build-time hardcoded" findings F2/F3 predate this migration).

## 1. Server-URL storage and config — Done (one amendment)

- Done: runtime server module is `src/features/server/utils/serverConfig.ts`
  (normalize/validate: scheme required, `http(s)` only, sub-paths rejected,
  canonical bare origin) + `serverStore.ts` + `serverStorage.ts`.
- Amended: the URL persists in **AsyncStorage** (`@sonic_server_url`), not
  SecureStore. SecureStore keeps session secrets (tokens, device ID); ADR 0001
  records the deviation.
- Done: boot load in `serverStore.doLoad()` — a stored URL wins; with no
  stored URL (first launch; the build-time `EXPO_PUBLIC_API_URL` seed was
  removed 2026-12-20) the app goes `unconfigured` and the server-setup
  screen takes over with an empty field. A storage-read failure stays
  `unconfigured` without writing anything (never overwrites an unread URL).

## 2. Static implementation points — current state (verified)

| # | File | Symbol | Status |
|---|------|--------|--------|
| 1 | `src/api/apiClient.ts` | `BASE_URL`, `MEDIA_URL`, axios `baseURL` | Done: `let` live bindings starting undefined (no env seed); `setApiServerUrl()` re-points bindings + axios defaults. `MEDIA_URL` always follows the active server. Readers must read at call time. |
| 2 | `src/features/auth/utils/tokenManager.ts` | refresh | Done: reads `BASE_URL` at call time; session-generation guard discards stale-refresh writes after a switch. |
| 3 | `src/features/playback/services/playerSetup.ts` | progress-sync URL | Done: config is built in `setupPlayer()`, which `ServerGuard` calls only after the server is known; `recreatePlayer()` (destroy + re-setup) re-points it on switch. |
| 4 | `src/features/playback/utils/playbackHelpers.ts` | former `getPlaybackUrl()` | Done (removed): no such helper exists; playback holds the backend `streamUrl` directly. |
| 5 | `src/features/song/utils/shareSong.ts` | `SHARE_LINK_BASE` | Partial by design: still the fixed `https://music-sonic.vercel.app` (`src/lib/shareLinkBase.ts`). This host is the universal-link identity and must match the intent filter; it is deliberately not the server URL. Song links carry external ids only; a ytm link may also carry a valid iTunes id as preview-only `&it=` (web preview card metadata — the app resolves by the YouTube id and ignores `it`). Shares send the link only via `shareLinkOnly()` (`src/lib/shareLink.ts`: Android `message`, iOS `url`, item title) so receiving apps render the preview card. |
| 6 | `src/features/collections/hooks/useCollectionActions.tsx` | playlist share | Partial by design: same fixed base; the issuing server travels as `?issuer=<server URL>` on `/p/<shareId>` links. |
| 7 | `src/features/collections/components/CollectionAlbumHeader.tsx` | share button | Done: delegates via the `onSharePress` prop; builds no links itself. |
| 8 | `src/features/home/components/HorizontalSongCard.tsx` | album share link | Done: now builds on `SHARE_LINK_BASE` (`/collections/<id>?isRemote=true`); song rows go through `shareSong()`. (No longer `MEDIA_URL`.) |
| 9 | `app.json` | `android.intentFilters` | Not done by design (identifier): host `music-sonic.vercel.app` unchanged; changing it is a deployment/release decision and must stay in sync with row 5. |
| 10 | `src/features/song/screens/SongDeepLinkRouteScreen.tsx` | song resolver | Partial: validates external share ids (`isValidShareId`), resolves via iTunes lookup / YTM search, fails safe to `/home` with a toast; a preview-only `&it=` param is ignored (malformed values dropped at capture in `src/lib/deepLinkTarget.ts`). Still assumes links arrive on the fixed host/scheme. |
| 11 | `src/features/app-validations/services/versionService.ts` | `CONFIG_URL` | Not done (deployment-owned): GitHub Raw app-config URL unchanged. |
| 12 | `app.json` | `updates.url`, `extra.eas.projectId` | Not done (deployment-owned): Expo update channel unchanged. |

Media always follows the active server (row 1); there is no pinned-media
env var. If a future deployment splits web-share and API hosts, rows 5/9
are the coupling points.

## 3. Auth handling on server change — Done

- Done: `performServerSwitch()` (`src/features/server/utils/serverSwitch.ts`)
  invalidates the session generation first (`sessionGeneration.ts`: in-flight
  token refreshes for the old server skip every write to the new session),
  then clears both tokens + user via the same `tokenStorage.clearTokens()` +
  `resetAuth()` sequence as the 401 interceptor. No best-effort server logout
  call, so a dead old server cannot stall the switch.
  Sequenced, not rollback-atomic: steps run in order with no undo (tokens/cache
  cleared at steps 1–5, new URL persisted only at step 6), so a failure in a
  late step (e.g. `clearTokens()` or `setServer()`) can leave a partial-reset
  state — signed out, possibly still on the old URL. Every step is idempotent,
  so retrying the switch finishes it. Validation failure or cancel never
  starts the reset.
- Done: `/health` validation client (`src/features/server/api/serverValidation.ts`):
  plain `fetch` bypassing the shared `apiClient` (no interceptors, no token
  refresh, no global toasts → no double-toast), 15 s timeout, Sonic identity
  proven by response-body shape, inline error states.
- Unchanged default: device ID (`sonic_device_id` in `apiClient.ts`) stays
  global per device, not namespaced per server.
- Related fix since the original checklist: logout now also clears the React
  Query cache — `AuthGuard`'s unauthenticated effect calls `queryClient.clear()`
  (plus persisted home sections and search recents). There is still no single
  shared `clearSessionCaches()` helper; switch and logout clear through their
  own paths.

## 4. Playback handling on server change — Done

- Done: the switch cancels job polling (generation-guarded
  `cancelJobSession()` / `JobPollingCancelledError`), playlist resolution,
  smart-queue work + radio reset, list-queue work, and playback recovery;
  then stops playback via the same `stop()` path `AuthGuard` uses on logout
  (native stop + queue clear + playback-store/`trackMap` reset); clears the
  native progress-sync token; and re-points the player with `recreatePlayer()`.
  See ADR 0003 for the verified `@rntp/player` v5 destroy/re-setup route
  (no progress-sync URL-update API; no restart fallback remains).
- Done by construction: the native queue is cleared, never rebuilt, so no
  server-issued `playbackToken` or `streamUrl` crosses servers; queued
  tracks re-resolve via `POST /song/play` on next play.
- Backend contract satisfied by the new server: `POST /song/play`,
  `GET /song/job/:id`, `GET /recommend`, `/playlist/*`, `/listening/*`,
  `/discovery/genre`, `/auth/*`, plus `song.streamUrl` + `playbackToken`
  semantics — see `docs/contracts/` (`playback.md`, `library-search.md`,
  `authentication.md`). Missing `/recommend` still fails silently:
  `getRecommendations()` returns `[]` on any error.

## 5. UI — Done except QR

- Done: manual URL entry on the first-launch/login server-setup screen
  (`src/features/server/screens/ServerSetupScreen.tsx`, route
  `(auth)/server-setup`) and in Profile/Settings server management
  (`ServerManagementScreen`, route `/settings/server`, reached from the
  settings hub).
- Not done: QR scan entry. No camera/barcode dependency is installed
  (`package.json`) and no QR code exists in `src/`; adding one still needs
  permissions + EAS config.
- Done: validation UX — editing → validating (`/health`) → explicit confirm
  (warns: sign-out + playback stop) → switching. Unreachable/invalid input
  shows an inline error and keeps the old server; same-URL input is rejected;
  a `setupRequired` backend is rejected in the switch flow with guidance to
  use the login-screen setup path.
- Done beyond the original scope: first-launch backend setup wizard
  (`SetupWizardScreen` + `useSetupWizard` + `setupApi.ts`, route
  `(auth)/setup-wizard`; contract `docs/contracts/backend-setup.md`), the
  post-setup create-admin flow, and admin screens for songs, storage, and
  users (`/admin-songs`, `/admin-storage`, `/admin-users`, admin-guarded).

## 6. Verification checklist — still open (unverified on device)

None of these were exercised on a device for this status rewrite; boxes stay
unchecked. Where unit tests pin the logic, that is noted — unit-green is not
device proof.

- [ ] Fresh install: setup screen shows with an empty server field (`useServerSetup.ts`); nothing is persisted until the user presses Connect. (Unverified on device.)
- [ ] Invalid URL (typo, non-HTTP, timeout, non-Sonic host) is rejected before save. (Logic pinned by `serverConfig.test.ts` + `serverValidation.test.ts`; on-device timeout/reachability unverified.)
- [ ] Server switch clears tokens, user, caches, queue, jobs, smart-queue, polling. (Sequence in `performServerSwitch()`; device ordering unverified.)
- [ ] Playback stops on switch; no audio continues against the old server. (Unverified on device.)
- [ ] Login → play → background → lock-screen controls work against the NEW server. (Unverified on device.)
- [ ] Progress sync posts to the NEW `/listening/progress-sync` with a fresh token. (Unverified on device.)
- [ ] Share links and deep links resolve against the correct host. (Fixed-host behavior pinned by `shareLink.test.ts` / `playlistShareLink.test.ts` / `deepLinkTarget.test.ts`; tapping a real link on device unverified.)
- [ ] Old-server data never flashes after switch (no stale playlists/history). (Unverified on device.)
