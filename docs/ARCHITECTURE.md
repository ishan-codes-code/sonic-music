# Sonic Music — Locked Architecture Reference

> This is the project's architectural baseline. It records the repository structure AS IT EXISTS.
> Agents must preserve this structure (see `AGENTS.md` preservation rules) and update this file
> whenever an approved structural change makes it inaccurate.

- Baseline commit: `c7db351` (`c7db351106d0e815db162e5559187a5787465435`, 2026-12-13) — the parent of
  the commit that re-baselined; the stats below describe that tree exactly.
- Baseline stats: `src/` holds **333 files, 46,672 lines** at `c7db351` (method: `wc -l`; per-file table in `docs/FILE_INVENTORY.md`).
- Structural delta (refactor/split-player, 3 commits on `77a0667`): dead-code removal (commit 1:
  `enqueue`/`extendQueue`/`syncQueueTokens`, `SocialAuthButtons`, `ui/accordion` + `ui/dropdown-menu`,
  `repeatOnceUsed` + setter, `TrackSource` "enqueue", 29 unused imports); `usePlayer` split (commit 2:
  `services/queueLock.ts` + `services/playlistReorder.ts`, `hooks/useQueueActions.ts` +
  `hooks/usePlaylistPlayback.ts` + `hooks/useTransport.ts`, drawer sync moved to `playlistReorder`;
  `CollectionScreen` → `hooks/useCollectionPlayback.ts` + `hooks/useCollectionActions.tsx`); module-level
  play-op counter (commit 3, `queueLock.test.ts`). Suites 699 green, `tsc --noEmit` clean.
- Structural delta (fix/ui-ux-batch-1, on `5464444`): +5 files, no moves/renames —
  `search/utils/recents.ts` + `recents.test.ts` (mixed recents `(type, id)` rules),
  `library/utils/libraryLayout.ts` + `libraryLayout.test.ts` (grid/list parse/toggle),
  `library/store/libraryLayoutStore.ts` (persisted layout hydration). Behavior-only edits
  in header-menu/TabHeader (16px edge alignment), SearchScreen + prefs store + album/artist
  cards (chips on focus, mixed recents), LibraryScreen (persisted layout), PlayerQueueDrawer
  (Timer removed, shuffle-only footer, `#0a0a0a`) + SleepTimerDrawer (`#0a0a0a`), Toast
  (top default, above sheet), drawer store/sheet (`openId` + layout-deferred dynamic snap).
  Suites 887 green, `tsc --noEmit` clean. Re-baseline the commit hash on commit.
- Structural delta (fix/ui-ux-batch-1 batch 2, on `5464444`): behavior-only edits, no
  files added/moved — HeaderMenu gains a confirmed Sign out entry; HomeFeedHeader
  time-of-day subtitles; tab-bar labels single-weight (`font-heading-medium`, no jump);
  Search song taps dismiss the keyboard + album/artist memo compares `onRemove` presence;
  ContinueListeningCard whole-card tap; AuthGuard logout clears the full query cache.
  Suites 887 green, `tsc --noEmit` clean. Re-baseline the commit hash on commit.
- Structural delta (fix/ui-ux-batch-1 review fixes, on `2deb16c`): behavior-only
  edits, no files added/moved — session cleanup pairs the job-polling cancel with
  `clearJobs()` via `cancelJobSession()` (sign-out `stop()` + server switch);
  AuthGuard's unauthenticated branch clears search recents (`clearRecent` clears
  memory first, then storage); `logout` re-reads the refresh token after a
  token-removal failure — rejects with the session kept when it survives (both
  sign-out dialogs show the failure + retry), finishes sign-out when already gone;
  Search blurs the input on `keyboardDidHide`; artist recents keyed by
  (type, provider, id); player artwork ~9% larger capped by measured hero height.
  893 tests green, `tsc --noEmit` clean. Re-baseline the commit hash on commit.
- Structural delta (fix/ui-ux-batch-1 review round 3, on `2581e33`): behavior-only
  edits, no files added/moved — `clearRecent` clears memory synchronously before
  the storage removal; `logout` distinguishes token-removal partial failure via
  refresh-token re-read (retry vs finish, loading-ownership guarded); recents
  clear moved from `stop()` to AuthGuard's unauthenticated branch (sign-out +
  server switch via `resetAuth()` only, not Clear cache / admin storage resets /
  first server setup). Re-baseline the commit hash on commit.
- Structural delta (fix/song-deep-link-reentry + fix/audit-fixes-batch-1, on `a09ee92`): behavior-only
  edits, no files added/moved/renamed — `/song/[id]` resolver remounts on the `source|id` route key
  with an attempt lifecycle (generation + abort, in-flight key cleared at commit) and focus re-entry
  for same-link reopens, home-tab-first `/player` push so Back never re-triggers resolution (failed
  plays dismiss `/player` only while it is showing); `addSongToPlaylistMutation` +
  `deletePlaylistMutation` also invalidate `["collection", playlistId, false]` +
  `["playlistIdsBySong", …]`; `usePlayer` drops the per-hook `isSettingUp` mutex in favor of
  `playerSetup.ts` module-level in-flight deduplication; `HorizontalSongCard` album share builds on
  `SHARE_LINK_BASE`; `shouldSkipRefresh` also skips `/auth/refresh` 401s (`isRefreshRequest`);
  `OTAUpdateScreen` clears `fakeProgressInterval` in a `finally` and on unmount. Suites 895 green,
  `tsc --noEmit` clean. Re-baseline the commit hash on commit.
- Structural delta (fix/audit-fixes-batch-1 review fixes): behavior-only edits, no files
  added/moved — remote album links (`/collections/<id>?isRemote=true`) captured as pending
  deep-link targets so they survive login; stop-safe `isCurrent` checks in manual queue
  actions (`playNext`/`addToQueue`); player artwork sized to the controls column
  (width − 56, 0.44H cap, 8% upward bias in the hero). Re-baseline on commit.
- Structural delta (uncommitted, 2026-11-21): +`src/features/server/` slice (7 files, 598 lines)
  plus `ServerGuard` in `src/app/_layout.tsx` (+39), runtime URL support in `src/api/apiClient.ts`
  (+20), lazy config in `playerSetup.ts` (+5). Working tree: **190 files, 16,517 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (uncommitted, 2026-11-22, Settings hub + Server Management):
  +`src/features/settings/` slice (3 files, 155 lines), +`src/app/(tabs)/settings/` routes
  (3 files, 15 lines) replacing `src/app/(tabs)/profile/index.tsx`, +server-switch UI in
  `src/features/server/` (`ServerManagementScreen`, `useServerSwitch`; 2 files, 415 lines),
  +playback session-reset primitives (+106). Working tree: **197 files, 17,208 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (uncommitted, 2026-11-22, Login → Server Setup review):
  +`src/app/(auth)/server-setup.tsx` route (5 lines) + shared `performServerSwitch()`
  (`src/features/server/utils/serverSwitch.ts`, 67 lines) extracted from `useServerSwitch`;
  also records the earlier race-fix drift (+32 playback). Working tree:
  **199 files, 17,341 lines**. Re-baseline the commit hash on commit.
- Structural delta (uncommitted, 2026-11-22, contextual setup CTA):
  `useServerSetup` 89→105 + `ServerSetupScreen` 171→180 (Login/Continue label).
  Working tree: **199 files, 17,366 lines**. Re-baseline the commit hash on commit.
- Structural delta (uncommitted, 2026-11-22, setup CTA + keyboard polish):
  no back button, Continue + green check when the configured URL is untouched,
  focus scrolls the input above the keyboard. `useServerSetup` 105→103,
  `ServerSetupScreen` 180→176. Working tree: **199 files, 17,360 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (uncommitted, 2026-11-22, Android keyboard-aware scroll):
  +`src/components/useKeyboardAwareScroll.ts` (65 lines, shared by auth +
  server) replaces the setup screen's blind `scrollToEnd` hack; Login 141→146,
  Signup 149→155, ServerSetupScreen 176→170. Working tree:
  **200 files, 17,430 lines**. Re-baseline the commit hash on commit.
- Structural delta (uncommitted, 2026-11-22, keyboard-scroll geometry fix):
  compensate the scroll API's full-screen assumption with the live safe-area
  top inset (`useKeyboardAwareScroll` 65→79). Working tree:
  **200 files, 17,444 lines**. Re-baseline the commit hash on commit.
- Structural delta (uncommitted, 2026-11-22, dynamic keyboard bottom padding):
  hook tracks keyboard height and exposes bottom padding (79→126); scrolling
  is sequenced after the range grows via onContentSizeChange. Login 146→155,
  Signup 155→164, ServerSetupScreen 170→176. Working tree:
  **200 files, 17,515 lines**. Re-baseline the commit hash on commit.
- Structural delta (uncommitted, 2026-11-22, PR #10 review races):
  +`utils/sessionGeneration.ts` (23); refresh guards (`apiClient` 225→260,
  `tokenManager` 121→144), pre-request polling capture (`pollingResolver`
  208→231, `playbackApi` 42→56, `jobResolver` 13→16), `serverStore` 97→122
  (first-time stale-token clear, storage-failure safe load), `serverStorage`
  47→45, `serverValidation` 97→112, `useServerSetup` 103→124, hook 126→137,
  `serverSwitch` 67→71, `index` 35→39. Working tree:
  **201 files, 17,714 lines** (committed as f7166a0 without re-baseline).
- Structural delta (uncommitted, PR #10 follow-up: token-refresh race close):
  generation-tagged refresh queue + ownership (`apiClient` 260→327),
  `tokenManager` 144→161 (takeover + guarded finally), `sessionGeneration`
  23→53 (invalidation listeners), `index` 39→40. Working tree:
  **201 files, 17,829 lines**. Re-baseline the commit hash on commit.
- Structural delta (uncommitted, PR #10 audit fixes: storage race close):
  serialized + generation-stamped token storage (`tokenStorage` 32→95);
  captured-URL + `saveTokensIfCurrent` refreshes (`apiClient` 327→349,
  `tokenManager` 161→186); radio guards (`smartQueueService` 444→491);
  `playPlaylist` cancellation return (`usePlayer` 562→566). Working tree:
  **201 files, 17,990 lines**. Re-baseline the commit hash on commit.
- Structural delta (uncommitted, foreground playback resync):
  +`playback/services/nativeSync.ts` (142, shared native→store resync);
  `PlaybackSync` 318→316 (extracted metadata/status mapping, AppState
  foreground resync); `trackPlayerService` 84→90 (headless resync call).
  Working tree: **202 files, 18,136 lines**. Re-baseline the commit hash on commit.
- Structural delta (uncommitted, resync optimistic-song guard):
  `nativeSync` 142→149 (skip track sync while a stream request is pending).
  Working tree: **202 files, 18,143 lines**. Re-baseline the commit hash on commit.
- Structural delta (uncommitted, resync error-priority fix):
  `nativeSync` 149→152 (native errors applied before the pending-job guard).
  Working tree: **202 files, 18,146 lines**. Re-baseline the commit hash on commit.
- Structural delta (uncommitted, headless full-metadata fix):
  `trackPlayerService` 90→91 (transition applies `syncTrackMetadata` directly).
  Working tree: **202 files, 18,147 lines**. Re-baseline the commit hash on commit.
- Structural delta (uncommitted, server wizard finalize):
  `/health` validation (`serverValidation` 112→147, `db`/`storage` states +
  `db-unconfigured`/`db-down` codes), bounded remote-config fetch
  (`versionService` 164→187, 10s timeout), first-connect success toast
  (`useServerSetup` 124→133), "Configured" management label (copy-only),
  +focused `node:test` suites (`serverConfig` 177, `serverValidation` 251,
  `versionService` 224). Working tree: **205 files, 19,098 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (uncommitted, backend setup wizard):
  authoritative `/health` identity + `setupRequired` routing
  (`serverValidation` 147→200, `parseHealthPayload` shared with the poll),
  +setup API (`setupApi` 514: `/setup/status`, `/setup/config`, readiness
  poll) +wizard state (`useSetupWizard` 371) +4 step components
  +`SecretInput` (543) +`SetupWizardScreen` (142) +`(auth)/setup-wizard`
  route; wizard routing in `useServerSetup` (133→143), setup-target block
  in `useServerSwitch` (138→148), barrel 40→71; +`setupApi.test` (484),
  `serverValidation.test` 251→327. Working tree: **215 files, 21,438
  lines**. Re-baseline the commit hash on commit.
- Structural delta (uncommitted, setup navigation race fix):
  always-mounted root Stack (guards overlay + redirect via new pure
  `setupNavigation`, 296) + commit-driven wizard routing (`setupPending` +
  `setupRequestId` in `serverStore` 122→159) + 33 node:test regressions
  (`setupNavigation.test`, 933); `_layout` 320→382, `index.tsx` renders null,
  `useServerSetup` 143→161, `useSetupWizard` 371→375, `serverSwitch` 71→75,
  barrel 71→94. Working tree: **217 files, 22,816 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (uncommitted, setup wizard 5-step + boot discovery):
  token → storage → playback → API keys → finish wizard (no database step,
  no skip; one-shot save; session-validating completion to home/login),
  `useSetupWizard` 375→427, `setupApi` 514→579, `serverValidation` 200→210
  (Termux-installer branch), `setupNavigation` 296→330 + 36 node:test
  regressions (`setupNavigation.test` 933→1017), `useServerSetup` 161→156
  (always re-validates), `serverStore` 159→175 (`markSetupPending`),
  `_layout` 382→462 (background boot `/health` discovery),
  -`SetupDatabaseStep` +`SetupPlaybackStep` +`SetupApiKeysStep` +`SetupField`,
  `SetupInitializeStep`→`SetupFinishStep`, barrel 94→101. Working tree:
  **219 files, 23,365 lines**. Re-baseline the commit hash on commit.
- Structural delta (uncommitted, wizard abandon + single session check):
  wizard `beforeRemove` releases `setupPending` (`useSetupWizard` 427→448),
  idle-only auth init (`setupNavigation` 330→360 + 43 node:test regressions,
  `setupNavigation.test` 1017→1227), `_layout` 462→471, barrel 101→103;
  theme muted placeholders. Working tree: **219 files, 23,641 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (feat/local-storage, Local storage mode):
  health/setup advertise + parse `storageModes`; wizard mode selector +
  local path (R2 flow unchanged); pending playlist tracks resolve through
  the shared job poller into playlist-order native inserts. +`playback/
  services/playlistPendingService.ts` (234) +`playback/utils/streamHelpers.ts`
  (124) +`streamHelpers.test.ts` (196); `usePlayer` 694→948, `setupApi`
  579→703, `useSetupWizard` 448→572, `SetupStorageStep` 139→279,
  `serverValidation` 210→244; `getPlaybackUrl()` removed. Working tree:
  **223 files, 25,476 lines**. Re-baseline the commit hash on commit.
- Structural delta (feat/local-storage, pending-insertion race fix):
  per-entry owned pipelines (pending/resolving/inserting/ready/failed),
  injected effects, joinable runs. +`playback/services/jobCancellation.ts`
  (21) +`playlistPendingService.test.ts` (406, 8 tests);
  `playlistPendingService` 234→351, `usePlayer` 948→987, barrel 34→38.
  Working tree: **225 files, 26,059 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (feat/local-storage, sequential queue + 429 + cleartext):
  sequential background resolution + serialized inserts, HTTP 429 wait with
  Retry-After honor, Termux warning, expo-build-properties cleartext flag.
  +`playback/services/rateLimit.ts` (92) +`rateLimit.test.ts` (184);
  `playlistPendingService` 351→409, `pollingResolver` 235→285,
  `playlistPendingService.test` 406→577. Working tree:
  **227 files, 26,631 lines**. Re-baseline the commit hash on commit.
- Structural delta (feat/admin-storage, admin storage settings):
  admin-only Settings → Storage screen reusing the wizard's storage +
  playback steps and validation. +`server/api/adminStorageApi.ts` (593)
  +`server/api/adminStorageApi.test.ts` (776, 44 tests)
  +`server/hooks/useAdminStorage.ts` (605)
  +`server/screens/AdminStorageScreen.tsx` (384)
  +`server/utils/adminStorageReset.ts` (47, same-server playback reset)
  +`auth/utils/refreshError.ts` (46, network-refresh classifier)
  +`(tabs)/settings/storage.tsx` route (19, admin-guarded);
  `SetupStorageStep` 293→306 / `SetupPlaybackStep` 123→141 (optional
  admin props, wizard defaults unchanged), `SettingsScreen` 66→77 (admin
  row), `index`
  +36, `apiClient` +9 (network refresh preserves session), `auth.types`
  +5 (`role`), `_layout` +1 (hidden route). Working tree:
  **234 files, 29,194 lines**. Re-baseline the commit hash on commit.
- Structural delta (feat/admin-storage, root-stack admin route):
  admin storage moved off the mounted tab navigator (`(tabs)/settings/
  storage.tsx` → `src/app/admin-storage.tsx` 23, same guard) so every visit
  mounts fresh (no stale save phase, secrets, or dead back-blocker) and Back
  returns to Settings; +root `Stack.Screen` (`_layout` 471→478,
  `gestureEnabled: false`), Settings row pushes `/admin-storage`,
  `(tabs)/_layout` 157→156, `AdminStorageScreen` 384→389 (end clearance
  mirrors the mini-player footprint). Working tree: **234 files, 29,209
  lines**. Re-baseline the commit hash on commit.
- Structural delta (feat/admin-songs, admin songs management): Manage Songs
  screen listing stored files with local search/sort + one-at-a-time delete.
  +`server/api/adminSongsApi.ts` (643) +`server/api/adminSongsApi.test.ts`
  (809, 37 tests) +`server/hooks/useAdminSongs.ts` (263)
  +`server/screens/AdminSongsScreen.tsx` (385) +`app/admin-songs.tsx` route
  (23, admin-guarded root stack); `_layout` 478→480 (screen entry),
  `SettingsScreen` 77→86 (admin row), `index` 145→177. Working tree:
  **239 files, 31,375 lines**. Re-baseline the commit hash on commit.
- Structural delta (feat/admin-songs, shared SectionTabs): tab switcher moved
  `processing/components/SectionTabs.tsx` (67) → `src/components/
  SectionTabs.tsx` (93, generic keys + optional counts + spacing override,
  conditional shadow-sm removed — it crashed tab switches via a css-interop
  dev warning that throws on navigation context getters); adopted by
  Downloads (import only) and Manage Songs (`AdminSongsScreen` 385→360,
  hand-built tabs deleted). Working tree: **239 files, 31,376 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (feat/admin-users, admin users management): login 401s skip
  refresh (contactEmail handling removed); signup gains an optional setup token
  (single server-message toast) + a post-setup "Create admin account" route fed
  by a memory-only token; Users screen (Pending/Members, approve/reject/role
  actions, refetch-every-action, 403 state) + Settings row with pending badge +
  quiet focus role refresh. +`api/requestPolicy.ts` (52)
  +`api/requestPolicy.test.ts` (114, 8 tests) +`(auth)/create-admin.tsx` (41)
  +`app/admin-users.tsx` (23) +`auth/utils/pendingAdminToken.ts` (48)
  +`auth/utils/pendingAdminToken.test.ts` (77, 5 tests)
  +`auth/utils/validation.test.ts` (73, 5 tests)
  +`server/api/adminUsersApi.ts` (403)
  +`server/api/adminUsersApi.test.ts` (431, 21 tests)
  +`server/hooks/useAdminUsers.ts` (275)
  +`server/screens/AdminUsersScreen.tsx` (377); `apiClient` 358→373, `_layout`
  480→482, `(auth)/_layout` 12→13, `auth.types` 28→33, `useAuth` 39→42,
  `useSignup` 62→125, `auth/index` 15→31, `SignupScreen` 164→210, `authStore`
  134→154, `validation` 16→59, `useSetupWizard` 572→581, `server/index`
  177→208, `serverStore` 175→181, `setupNavigation` 360→379,
  `setupNavigation.test` 1229→1290 (+2 tests), `SettingsRow` 83→93,
  `SettingsScreen` 86→143. Working tree: **250 files, 33,697 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (fix/history-token, long-lived history token for progress sync):
  native progress-sync header moves from the 15-minute access token to a 30-day
  history token (`POST /auth/history-token`, fetched when missing or < 7 days to
  expiry; silent failures keep the old token; access-token fallback = old behavior
  on old backends). +`auth/utils/historyToken.ts` (182, lifecycle)
  +`auth/utils/historyTokenPolicy.ts` (110, pure predicates)
  +`auth/utils/historyTokenPolicy.test.ts` (234, 21 tests); `apiClient` 373→368
  + `tokenManager` 186→180 (header pushes removed); `useProgressSyncAuth` 50→61
  (mount + foreground triggers); `tokenStorage` 95→121 (history key + stamped
  save); `authStore` 154→167 (direct header clear); `auth.api` 21→37 +
  `auth.types` 33→37; `requestPolicy` 52→62 + `requestPolicy.test` 114→139
  (+2 tests); `playerSetup` 116→114. Working tree: **253 files, 34,326 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (perf/search-open-and-drawer + perf/scroll-drawer-polish,
  search prefs store): +`search/store/searchPrefsStore.ts` (135, zustand
  recents + YTM-toggle cache: once-per-slice AsyncStorage hydration,
  user-write-wins, failed-read retry) +`search/utils/hydration.ts` (51, pure
  ordering transitions) +`search/utils/hydration.test.ts` (113, 9 tests);
  `useRecentSongs` 68→25 + `useYtmSearchEnabled` 41→20 (thin store selectors,
  persistence owned by the store); +`search/utils/activeQuery.ts` (10,
  live-input gate for the debounced query) +`activeQuery.test.ts` (32, 3
  tests) +`search/utils/artwork.ts` (27, list-size artwork URLs) +
  `artwork.test.ts` (63, 6 tests). Search tree (§4) + inventory reconciled
  (28 files, 1,976 lines, incl. previously unrecorded YTM slice files).
- Structural delta (feat/settings-redesign follow-up 4, review fixes):
  Cache-size picker is disabled until the persisted preference hydrates (the
  provisional default can no longer suppress a real selection); Clear cache
  now waits (bounded poll of the sync native getters) until the player
  reports idle with an empty queue before deleting, and its toast reports
  "Cache clearing requested" because @rntp/player 5.13 `clearCache()` is
  fire-and-forget with no completion acknowledgement. Meet-the-dev social
  links keep a transparent 44px touch target. Doc corrections: cacheSize
  tree line no longer claims an apply decision; inventory `playerSetup` /
  `cacheSizeStorage` rows state selection only saves (no `recreatePlayer()`;
  callers handle server switching and dead-player recovery).
- Structural delta (feat/settings-redesign follow-up 3, miniplayer placement):
  AuthGuard's pre-login `dismissAll()` is gated on `router.canDismiss()` (skipped
  when already at the first screen). `MiniplayerScreen` moved from the root
  AuthGuard into `(tabs)/_layout` under the same authenticated-only condition
  (`PlaybackSync` stays in AuthGuard): the miniplayer now renders only inside
  the tab-bar navigator, so root-stack screens sliding over `(tabs)` cover it
  during their transition with no pathname hiding; playback itself is
  unaffected. Settings, Account, Server, Meet the dev and the admin screens
  dropped their miniplayer bottom clearance (110px padding / 118px footprint)
  for safe-area bottom inset + spacing; tab screens, collections and song
  pages keep their clearance. No transition changes. Working tree:
  **338 files, 49,939 lines**. Suites 760 green, `tsc --noEmit` clean.
- Structural delta (feat/settings-redesign follow-up 2, native stack transition):
  Settings, Account, Server and Meet the dev moved from hidden `(tabs)` routes to
  root-Stack screens (`app/settings/*`, `app/about/developers`, same URLs),
  registered with `animation: 'slide_from_right'` like admin-users; hidden tab
  entries removed (collections/[id] and song/[id] registrations and behaviour
  unchanged, detail-push tab interpolator retained for them). The tab-era back
  workaround is deleted (`lib/settingsBack`, header-menu/settings-row `from`
  params, custom BackHandlers): back is `router.back()` everywhere, except
  Server's hardware back still cancels a pending switch confirmation first.
  Stack-breakage fixes: admin route guards bounce via
  `server/components/AdminSettingsBounce` (pop to the Settings entry already in
  the stack; `replace('/settings')` only when nothing to pop to) so no duplicate
  Settings is stacked, and AuthGuard `dismissAll()`s before its login replace so
  sign-out and server-switch leave no stale screen reachable by Back (the paired
  `stop()` clears playback and the miniplayer). Guard segment tests use
  root-stack shapes. Row icons are plain ~20px glyphs (no tiles) on Settings,
  Server and Meet the dev; `SettingsRow.tone` (amber server row) removed, badge
  kept. Content cards on those three screens are borderless `bg-popover`;
  inputs, buttons, notice banners, and the dropdown keep borders. Working tree:
  **338 files, 49,927 lines**. Suites 760 green, `tsc --noEmit` clean.
- Structural delta (feat/settings-redesign follow-up, dropdown/popover/cache/back):
  +`components/ui/dropdown-menu.tsx` (182, react-native-reusables-style wrapper over
  `@rn-primitives/dropdown-menu` in the alert-dialog pattern; `Content` renders
  inside a full-screen `Overlay` so an outside tap closes it); `header-menu.tsx`
  rebuilt on the wrapper with no direct primitive imports (items, end alignment,
  and `from` behaviour unchanged). Dark `popover` token raised to 9% lightness
  (`global.css` + `lib/theme.ts`); dropdown content and the `SettingsSection`
  card surface use `bg-popover` (`background`/`card` untouched). Cache-size
  selection now only saves the preference (info toast "Cache size saved. Applies
  after the app is fully closed.", error toast on save failure): the
  stop/recreate/confirm apply path and `cacheSizeApplyAction` (+ its tests) are
  deleted; the shared in-flight `setupPlayer()` and the stop-first Clear cache
  flow are unchanged. Back chain: Settings passes its origin tab to Server and
  Meet the dev, and both hand it back as `from` when returning to Settings
  (`lib/settingsBack` gains `parseSettingsOriginTab`/`settingsBackRoute`, loses
  the unused 'account' origin; Server hardware back still cancels a pending
  switch confirmation first; tab backBehavior unchanged). Working tree:
  **338 files, 50,081 lines**. Suites 760 green, `tsc --noEmit` clean.
- Structural delta (feat/settings-redesign commit 3, remove Downloads):
  Tabs are now Home/Search/Library. Deleted the `(tabs)/processing` route +
  tab and the screen-only processing code (`ProcessingScreen`,
  `ProcessingJobCard`, `useProcessingJobs`, `useJobActions`, section types,
  `utils/song.ts`, the feature barrel; `getDisplayStatus` removed from
  `utils/progress.ts`). Kept deliberately: `useJobStore`, job polling
  (`pollingResolver`, `jobResolver`, playlist/list pending services), and
  `useJobProgress` + `utils/progress.ts` (the player loading indicator reads
  them via `PlaybackLoadingIndicator`). Comments that named the
  Processing/Downloads tab now describe the shared job store. Working tree:
  **337 files, 49,956 lines**.
- Structural delta (feat/settings-redesign commit 2, Settings/Account/cache):
  +`components/ui/confirm-dialog.tsx` (66, shared confirm dialog) +
  `playback/utils/cacheSize.ts` (66, tested pure rules) +
  `playback/services/cacheSizeStorage.ts` (37, `@sonic_cache_size_bytes`
  per-device preference) + `settings/components/SettingsSection.tsx` (26,
  labelled divider-free group cards) + `CacheSizePicker.tsx` (63, bottom-sheet
  options). `playerSetup` reads the persisted size and shares one in-flight
  setup across concurrent callers (114→139); `SettingsRow` became an
  in-card row (93→117); Settings is grouped Playback/Server/Admin/About with
  the Account row removed; Account is initial+name+email+confirmed sign-out.
  Native verification (@rntp/player 5.13.0 Android `TrackPlayerModule` /
  `TrackPlayerPlaybackService` / `MainThreadMediaController`): setup stores a
  new `PlayerConfig`, but the `SimpleCache` is built once in service
  `onCreate` and `destroy()` only releases the controller, so a new size is
  not guaranteed live in-process — UI copy: "Applies after the app is fully
  closed" (no applied claim, no space-used figure). `clearCache()` removes
  every key on a background thread with no player coordination (current-song
  spans included), so Clear cache stops playback first (owner-approved).
  Suites 764 green, `tsc --noEmit` clean.
- Structural delta (feat/settings-redesign commit 1, header menu):
  +`components/ui/header-menu.tsx` (66, shared ellipsis dropdown over
  `@rn-primitives/dropdown-menu`: Account/Settings with `from` origin param) +
  `lib/settingsBack.ts` (57, origin-tab back resolution);
  -`features/profile/components/` (`ProfileAvatar`; its only callers were the
  Home/Search/Library headers, now carrying the far-right HeaderMenu).
  Settings/Account/Server/Developers back navigates to the origin screen via
  `from` (the (tabs) default `initialRoute` backBehavior made `router.back()`
  land on Home from Search/Library); CollectionScreen back unchanged.
  Suites 389 green, `tsc --noEmit` clean.
  Working tree: **272 files, 36,738 lines**. Re-baseline the commit hash on commit.
- Structural delta (perf/navigation-feel, tab transitions): +`lib/tabTransitions.ts`
  (67, tested transition stops/evaluators + active-tab derivation) +
  `lib/tabTransitions.test.ts` (85, 11 tests); `(tabs)/_layout` rewritten to the
  standard tabPress + navigate bar (fixes duplicate push on active nested-stack
  tabs) with custom scene interpolators (fade+rise tab switch, push-style hidden
  details) + `freezeOnBlur` (no-op while animated in bottom-tabs 7.16.1);
  admin screens + genre push `slide_from_right`. Suites 400 green,
  `tsc --noEmit` clean. Working tree: **274 files, 36,986 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (feat/search-redesign, search pages redesign):
  +`search/components/SearchSourceChips.tsx` (69, memoized
  Default/YouTube Music pills over the YTM-toggle selector) +
  `search/components/SearchResultsSkeleton.tsx` (55, static 8-row loading
  skeleton) +`search/utils/rowDuration.ts` (27, `formatRowDuration()`) +
  `rowDuration.test.ts` (78, 11 tests); `SearchFocusScreen` 262→256 (chips
  replace the Switch row, 44px back+input header, skeleton replaces the
  spinner, results rows show duration); `SearchScreen` 53→52 (dead Camera
  icon removed, Pressable fake bar); `RemoteSongListCard` 348→365 (optional
  `showDuration`; the recorded 375 was stale). Search tree (§4) + inventory
  reconciled (32 files, 2,198 lines). Suites 411 green, `tsc --noEmit`
  clean. Working tree: **278 files, 37,225 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (feat/search-redesign, row-duration revert):
  -`search/utils/rowDuration.ts` (27) -`rowDuration.test.ts` (78, 11 tests);
  `RemoteSongListCard` 365→348 (optional `showDuration` removed, row back to
  its pre-redesign bytes); `SearchFocusScreen` 256→255. Search tree (§4) +
  inventory reconciled (30 files, 2,092 lines). Suites 400 green,
  `tsc --noEmit` clean. Working tree: **276 files, 37,102 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (feat/search-redesign, chips fix): `SearchSourceChips`
  69→52 (colors + layout via className like every other button in the app
  — amber-400/black selected, #282828/grey unselected — after the
  StyleSheet-delivered chip background did not render; opacity-only press
  feedback); chips render only while a query is typed (hidden over
  recents). Search tree (§4) + inventory reconciled (30 files, 2,075
  lines). Suites 400 green, `tsc --noEmit` clean. Working tree:
  **276 files, 37,085 lines**. Re-baseline the commit hash on commit.
- Structural delta (feat/search-redesign, history-row look): `HistorySongCard`
  276→288 (row mirrors the song-row design: 48px artwork with ml-4/mr-3,
  list-size URL + recyclingKey, same title/subtitle sizes, ghost icon
  buttons with EllipsisVertical; playedAt line, remove flow and dialog
  untouched). History section reconciled (5 files, 507 lines). Suites 400
  green, `tsc --noEmit` clean. Working tree: **276 files, 37,104 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (feat/player-overhaul, player smoothness + song correction):
  queue drawer renders one-pass `UpcomingRowModel`s (stable keys/handlers,
  no-op refetch skip; drawer →310, row →240 with render-field comparator,
  header →42); miniplayer progress owns its own subscription (→216);
  +`playback/utils/correctionResult.ts` (60) + test (88, 9),
  +`extractYoutubeId.ts` (84) + test (94, 38), +`correctionCaches.ts` (28)
  + test (32, 1), +`services/songCorrectionService.ts` (136),
  +`components/FixSongDrawer.tsx` (182); `SongInfoDrawer` →135;
  `playback.api` →20, `playbackApi` →86, types →212. Playback tree (§4) +
  inventory reconciled (60 files, 9,140 lines, incl. previously
  unrecorded/stale rows); contract gains `POST /song/:id/correct`.
  Suites 458 green, `tsc --noEmit` clean. Working tree:
  **284 files, 38,224 lines**. Re-baseline the commit hash on commit.
- Structural delta (feat/player-overhaul, slim info drawer): `SongInfoDrawer`
  135→127 (detail rows removed; compact 80px horizontal header with album
  subtitle; actions render directly, no ScrollView; link failure toasts);
  `PlayerScreen` 148→150 (info drawer opens with dynamic sizing, no snaps).
  Playback section reconciled (60 files, 9,134 lines). Suites 458 green,
  `tsc --noEmit` clean. Working tree: **284 files, 38,218 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (feat/player-overhaul, drawer back + menu rows):
  `FixSongDrawer` 182→202 (back button swapping to the info drawer);
  `SongInfoDrawer` 127→122 (actions reorganized to icon + title + chevron
  menu rows). Playback section reconciled (60 files, 9,149 lines). Suites
  458 green, `tsc --noEmit` clean. Working tree: **284 files, 38,233 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (feat/player-overhaul, player UX polish):
  +`components/MarqueeText.tsx` (186); +`playback/utils/skipAvailability.ts`
  (47) + test (117, 8) + `hooks/useSkipNextState.ts` (47); `PlayerControls`
  185→267, `PlayerArtwork` 38→74, `PlayerHeader` 32→59. Components tree (§4)
  + inventory reconciled (21 files, 2,537 lines); playback reconciled (63
  files, 9,505 lines). Suites 466 green, `tsc --noEmit` clean. Working tree:
  **288 files, 38,775 lines**. Re-baseline the commit hash on commit.
- Structural delta (feat/player-overhaul, calm player motion): artwork
  pause/resume on eased withTiming (300/260ms, bezier(0.22, 1, 0.36, 1));
  repeat pop → 180ms fade; play/pause crossfade 150ms; all 8 player
  pressables opt into the existing `timing` feedback (80ms in / 160ms out,
  no shared-component change). Playback reconciled (63 files, 9,519 lines).
  Suites 466 green, `tsc --noEmit` clean. Working tree:
  **288 files, 38,789 lines**. Re-baseline the commit hash on commit.
- Structural delta (feat/player-overhaul, marquee + artwork fixes):
  marquee measurer unconstrained (Yoga FitContent clamp was the root cause;
  explicit 10000px width + pointerEvents none), overflow decision extracted to
  +`components/marqueeDecision.ts` (15) + test (42, 5);
  `MarqueeText` 186→203; `PlayerArtwork` 80→85 (shadow moved to the static
  outer node, `renderToHardwareTextureAndroid` on the scaled node). Components
  reconciled (23 files, 2,611 lines); playback reconciled (63 files, 9,524
  lines). Suites 471 green, `tsc --noEmit` clean. Working tree:
  **290 files, 38,868 lines**. Re-baseline the commit hash on commit.
- Structural delta (feat/player-overhaul, external-id song share):
  links carry `{SHARE_LINK_BASE}/song/{externalId}?source=` (website host
  matching the intent filter; UUIDs and `isRemote` dropped); receiver
  resolves itunes via lookup, ytm via `/search` video-id match;
  +`song/utils/shareLink.ts` (73) + test (141, 11); `shareSong` takes a
  `ShareTarget`; `SongDeepLinkRouteScreen` 213→182; `CollectionTrack` gains
  `youtubeId`/`externalId`. Suites 482 green, `tsc --noEmit` clean. Working
  tree: **292 files, 39,110 lines**. Re-baseline the commit hash on commit.
- Structural delta (feat/player-overhaul, queue drawer open):
  +`playback/utils/queueSnapshotCache.ts` (34) + test (54, 4); drawer seeds
  first paint from the snapshot, fetches once via Promise.all, mounts the
  list two frames after open behind a skeleton with a 200ms fade;
  initialNumToRender 15→8, batch 10→6, window 7→5; rows use list-size
  artwork + recyclingKey + timing pressable; `stop()` clears the cache.
  `PlayerQueueDrawer` 310→378, `PlayerQueueItem` 240→263, `usePlayer`
  1180→1184. Playback reconciled (65 files, 9,719 lines). Suites 486
  green, `tsc --noEmit` clean. Working tree: **294 files, 39,293 lines**.
  Re-baseline the commit hash on commit.
- Structural delta (feat/player-overhaul, review round: tall queue open,
  PR #31 comments 1–8, audit fixes a–d): queue snaps 62%/92% with an
  8-row skeleton + fetch-gated empty state; skip-next recomputes on
  active identity; `correctSong` rejects stale sessions; drawer gains
  `closeIfContent`; queue retention compares artwork
  (`hasSameQueueDisplaySequence`); up-front already-fixing refusal;
  `stop()` cancels job polls; +`tsconfig.test.json` with all 33 test
  headers on `tsc -p`; artwork shadow layer; marquee copy slack;
  `songId` queue payloads for backend rows; snapshot index patch on
  transitions. Suites 492 green, `tsc --noEmit` clean. Working tree:
  **294 files, 39,370 lines**.
- Baseline refresh (docs-only): §7 regenerated from `wc -l`, §4 tree
  counts corrected (app 28, features 235, processing 9, server 39),
  inventory reconciled row-for-row (62 stale counts fixed, incl.
  pre-existing drift), baseline hash now `4846096` here and in
  `FILE_INVENTORY.md`. Historical deltas above kept as the audit trail.
- Structural delta (feat/player-overhaul, queue first-open polish):
  single `92%` snap; footer clears the nav/gesture area via
  `useSafeAreaInsets`; skeleton (12 rows, 76px geometry, label bar)
  shows until gate + data readiness, then 200ms ease-out crossfade;
  +`hooks/useQueueSnapshotPrewarm.ts` (43) idle-fills the snapshot
  cache on player mount + queue/active changes. `PlayerScreen`
  163→168, `PlayerQueueDrawer` 387→411, `queueDrawerHelpers` 219→236
  + test 406→426 (32). Playback reconciled (66 files, 9,959 lines).
  Suites 496 green, `tsc --noEmit` clean. Working tree:
  **295 files, 39,479 lines**.
- Structural delta (feat/miniplayer-gestures, miniplayer swipe + marquee):
  +`miniplayer/hooks/useMiniplayerSwipe.ts` (378, UI-thread pan: text-only
  follow + fade, 25%-of-card/velocity commit, 40% hold + opposite-side
  slide-in on track change, 900ms ease-back fallback, reduce-motion
  opacity crossfade (ReduceMotion.Never), explicit rest style, rubber-band
  when unavailable, commit haptic);
  +`playback/hooks/useSkipPreviousState.ts` (47, live previous availability,
  recomputes on the published active index); `useSkipNextState` 50→53
  (same index subscription). `skipAvailability` 47→74 (wrap needs a tail)
  + test 114→178 (8→14); `MarqueeText` 207→214 (optional `paused`);
  `MiniplayerScreen` 216→317 (fixed expo-image artwork + stationary clip
  wrapper, display title + Inter artist, UI-thread background color ease);
  `usePlayer` 1192→1223 (setup-first explicit-index previous); store
  +`activeIndex` (210→217), types +field (212→216), `PlaybackSync` +
  `nativeSync` publish the index (322→326, 275→287).
  Suites 485 green (17 cancelled: network-dependent config/version suites,
  same 17 on the base commit), `tsc --noEmit` clean. Working tree:
  **297 files, 40,164 lines**.
- Structural delta (feat/immersive-player, Phase B: palette-driven player):
  +`playback/utils/playerGradient.ts` (320, tonal wash from base in HSL,
  post-overlay 4.5:1 clamp net (never fires), overlay interpolation,
  blur-inclusive 3:1 accent guard with lighten recovery, crossfade blend)
  + test (450, 42: post-overlay sweep, no-fire + no-olive pins, richness,
  overlay math, worst-case + recovery tint outcomes);
  +`utils/songArtworkUri.ts` (20, one cache-key rule);
  +`hooks/useColorPrewarm.ts` (101, idle warm + snapshot write-through,
  store-index reconcile); +`components/BlurredBackdrop.tsx` (72, 32px
  blurred artwork @0.75 with kill switch, onError unmount, instant under
  reduce motion); `utils/queueSnapshotCache` 45→70 + test 68→100 (warm
  index resolve + neighbor helpers, 6 tests).
  `PlayerBackground` 25→129 (600ms crossfade, layout-effect ordering,
  backdrop + readability overlay); `PlayerArtwork` 91→110 (single neutral
  shadow, shared pause scale); `PlayerControls` 278→311 + `PlayerSeek`
  99→100 (accent, display title, 70% artist, per-mode repeat icons +
  state dots); `PlayerScreen` 168→172; `MiniplayerScreen` 317→315
  (shared rule); `PlaybackSync` 326→330 (mounts prewarm); `nativeSync`
  287→273, store 217→210, types 216→208 (`trackColors` trio removed).
  `glowTintFor`/`blendTints` removed (artwork was the only reader);
  `compositeBuiltStop` removed (superseded by post-overlay composite).
  Suites 550 green (0 cancelled), `tsc --noEmit` clean. Working tree:
  **302 files, 41,318 lines**.
- Structural delta (feat/lyrics-view, lyrics view in the full player):
  +`src/features/lyrics/` slice (16 files, 875 lines: types, `lyricsApi`,
  `lyricsKeys`, `useLyrics`, view store, `findActiveLineIndex` + test (6),
  contrast-verified opacities + sweep test (21), `LyricsView`,
  `SyncedLyrics`, `ActiveLineTracker`, `PlainLyrics`, states,
  `LyricsToggleButton`, barrel); inactive lines raised 0.55→0.85 (0.55
  reads 2.9:1 on the hero worst case; 0.85 is the minimum passing 4.5:1
  value, pinned by the sweep). `PlayerScreen` 172→195 (footer
  Share/Lyrics/Queue, hero artwork↔lyrics 250ms crossfade, first-paint
  gated + instant under reduce motion); `PlayerControls` 311→312
  (`STATE_DOT_STYLE` export for the toggle); `requestPolicy` 75→87 +
  test 152→182 (`isLyricsRequest` error-toast silence, +2 tests);
  `correctionCaches` 28→35 + test 29→30 (lyrics invalidation via the
  leaf keys file, relative import for node:test). Contract gains
  `GET /song/:id/lyrics`. Suites 579 green (0 cancelled),
  `tsc --noEmit` clean. Working tree: **318 files, 42,267 lines**.
- Structural delta (feat/lyrics-view, player/lyrics polish round):
  inactive opacity 0.85→0.59 (26sp bold = AA Large Text 3.0:1; pure sweep
  minimum 0.574, shipped 0.59) + row scale 1.0/0.96 anchored left; edge
  fades 19%/20%, content padding 72/140 (Plain 16/64), FlatList tuning +
  measured-offset scrolls, 400ms seek-settle guard; `PlayerSeek` crisp
  white (accent prop removed) + edge-aligned geometry (slider −14, outer
  buttons −11, plus −7); Repeat glyph never swaps (`Repeat1` removed);
  `seek()` debug/delay stripped; hero shared-value crossfade replaces
  entering/exiting (no dismiss dark patch; player contentStyle black);
  header height = inset + 56; temp_-id lyrics gate (UUID predicate,
  skeleton until resolved); `stop()` hides lyrics view; state text /80 +
  pulse cancel. Lyrics 875→1,021 lines; playback rows refreshed.
  Suites 579 green, `tsc --noEmit` clean, lint 20E/100W (−1E).
  Working tree: **318 files, 42,474 lines**.
- Structural delta (feat/lyrics-view, smoothness round): `SyncedLyrics`
  rows/scroll fully UI-thread (activeIndex SharedValue + derived 220ms
  opacity, scale removed; Animated.FlatList + animated scroll handler,
  480ms glide, initial-settle snap on mount/reopen, frame-0 drag
  interrupt); hero height locked flex-1 (50% cap removed) + hardware
  textures on the artwork layer and `BlurredBackdrop`; `MarqueeText`
  phase loop (hold/scroll timers + withTiming callback) with rest-state
  left-edge-opaque mask via `getMarqueeMaskColors` (+2 tests).
  Lyrics 1,021→1,103 lines. Suites 581 green, `tsc --noEmit` clean,
  lint 20E/100W (unchanged). Working tree: **318 files, 42,632 lines**.
- Structural delta (feat/lyrics-view, smoothness fixes round): both
  `SyncedLyrics` scroll branches run via `runOnUI` module worklets
  (snap + 480ms glide, finish-gated programmatic flag); rows observe
  the shared active index directly (no derived value); container
  height is state (settle gated on layout) driving dynamic edge-clear
  padding (0.35H/0.48H) and 40/20/15 list tuning; line height 34 +
  py-2.5; `MarqueeText` pause ease-back settles via `afterPauseEase`;
  player proportions (artwork min(width−56, 0.42H), 23/29 title, 26px
  plus, 68px play circle, 28px skips, tabular timestamps, px-7 footer
  grid, header tracking). Lyrics 1,103→1,173 lines. Suites 581 green,
  `tsc --noEmit` clean, lint 20E/100W (unchanged). Working tree:
  **318 files, 42,713 lines**.
- Structural delta (feat/lyrics-view, final polish round): vivid accent
  (`controlTintFor`: s≥0.65, l≈0.6, grey stays white, 3:1 guard) +
  tests rewritten; state dots deleted (2.25 stroke + selected instead);
  lyrics-mode artwork thumbnail + marquee pause + entering-only title
  fade in `PlayerControls` (props from `PlayerScreen`); Android native
  `fadingEdgeLength` (MaskedView iOS-only), 700ms sheet-ease glide,
  list entering fade; reopen reset (index −1 on hide, settle forgotten,
  `settleDecision` helper + 6 tests); seek-hold (`seekHold` helper + 4
  tests); spacing scaled at 640dp (14/14/16 — full 14/18/20 gave 11.2dp
  slack). Suites 592 green, `tsc --noEmit` clean, lint 20E/100W.
  Working tree: **322 files, 43,049 lines**.
- Baseline refresh (docs, commit on top of `2486b5c`): stats above regenerated
  from the `2486b5c` tree (322 files, 43,049 lines); §7 playback reconciled to
  74 files / 11,619 lines (was 67/10,155 here vs 68/10,264 in the inventory),
  miniplayer 2/693, components 2,698. This commit also lands: mid-bright
  `#8c8c8c` tint worst case + saturation floor 0.75 (of the eight report hues
  only 260 still lightens; the rest pass at the vivid start); inactive lyrics opacity 0.42 (sweep minimum 0.40 on the same
  backdrop); blur radius 8; tracker held-index reconcile (`activeLineNotify`
  helper + 5 tests); temp-id resolution failure → empty state; `PlainLyrics`
  keyed per song; row a11y label/hint; fallback `animated` respects reduce
  motion; retry cancelled on drag, re-checked via refs, snap mode preserved;
  `PlayerSeek` hold keyed to the current song + late completions dropped;
  `seek()` returns boolean. Suites 597 green, `tsc --noEmit` clean.
  Working tree: **324 files, 43,285 lines**.
- Structural delta (feat/home-feed, from `release/4.0` `7ed8058`): Feed/Recents
  Stack+replace replaced by expo-router `Tabs` in `home/_layout` (`TabHeader`
  as top tabBar, `lazy`, `freezeOnBlur`, 180ms fade-only interpolator,
  `backBehavior: 'firstRoute'` so Android back on Recents returns to Feed;
  scenes pad `pt-12` under the pinned bar, `HistoryScreen` untouched);
  personalised sections `GET /home/on-repeat|rediscover|artist-mix|
  because-you-played` (`['home', section]`, 10-min staleTime, stale-only
  focus refetch, cleared on logout via `AuthGuard` + server-switch
  `queryClient.clear()`); home order greeting → Continue listening → Made
  for you (mix cards, `PlaylistArtwork` covers) → Because you played (ytm
  rows only) → Trending Songs → Top Albums (You Might Also Like + Trending
  Now removed); mixes open `CollectionScreen?mix=<section>` through the same
  home query (read-only: no share/edit/delete/remove, songId/youtubeId/
  trackKey playback, back to Home); `HomeFeedScreen` is a virtualised
  section `FlatList` (per-section queries, stable handlers,
  `getItemLayout`/`initialNumToRender={3}` on horizontal lists, no
  per-card `usePlayer`, `ContinueListeningCard` springify removed); charts
  request 25 (live-verified). +5 files in `features/home` (16 files,
  1,610 lines) +8 `homeFeed.test` regressions. Suites 605 green,
  `tsc --noEmit` clean, lint 20E/100W (baseline-red, no new errors).
  Working tree: **329 files, 44,150 lines**. Re-baseline on commit.
- Structural delta (feat/home-feed, collection/back + persistence round on
  `c908b92`, plus the `820fbc0` follow-ups): collection back is one `goBack`
  in `CollectionScreen` (`router.navigate` to the `from=home|library|search`
  tab, never `push`; no `from` → albums/mixes Home, playlists Library;
  deep-link fallback from mix/isRemote params), shared by the sticky header
  arrow (`backRoute`/`push` deleted) and a focus-only `BackHandler`; callers
  (Home albums+mixes, Library playlists) pass `from`, excluded from the
  screen `key` (id|mix|isRemote remount from `c908b92` kept, collections
  `freezeOnBlur: false` kept, Home Feed/Recents now also `freezeOnBlur:
  false`); `PlaylistArtwork` renders via expo-image (`memory-disk`,
  `recyclingKey`); Made-for-you is three fixed same-size slots (skeleton/
  retry/content/empty identical box) and every `/home/*` response persists
  in AsyncStorage keyed by server+user (`homeSectionStorage`, shown next
  launch while refetching, empty response removes the copy, cleared on
  logout + server switch); `SongListCard` rows take stable screen-owned
  queue handlers (no per-row `usePlayer`), collection list
  `initialNumToRender={8}`. +1 file in `features/home` (17 files, 1,756
  lines) +1 storage-key regression. Suites 606 green, `tsc --noEmit` clean,
  lint 20E/98W (baseline-red, no new problems). Working tree: **330 files,
  44,365 lines**. Re-baseline on commit.
- Structural delta (feat/home-feed, verification round on `93f4447`): mix
  items without songId/youtubeId/trackKey are dropped at normalize and at
  restore (`hasHomeItemIdentity`/`parseStoredHomeSection`); restored
  sections enter the cache with `updatedAt: 0` (stale until a live fetch
  succeeds, never replacing fresher network data); Because-you-played and
  the mix CollectionScreen show their error states only with no data;
  resolved-empty mixes take no slot (fixed order kept, skeleton cover
  margin aligned); Home `TabHeader` renders in layout flow via the
  installed navigator's `tabBarPosition: 'top'` (absolute bar + `pt-12`
  wrappers removed, no overlap at large font sizes); Recents refetches
  `['listening-history']` on focus in its route wrapper (HistoryScreen
  untouched, no remount); collection active-row match also compares
  youtubeId when both sides have one. +6 regressions (612 suites green),
  `tsc --noEmit` clean, lint 20E/98W (unchanged). Working tree: **330
  files, 44,520 lines**. Re-baseline on commit.
- Structural delta (feat/home-feed, review-findings round on `5190351`):
  empty-retained-data mixes excluded even on refetch error, stored-section
  parse hardened against JSON null, test header fixed; §7 Home 17/1,912 +
  Collections 8/1,593 refreshed to the tree. Baseline hash untouched (full
  re-baseline stays due as its own commit). Working tree: **330
  files, 44,531 lines**. Re-baseline on commit.
- Structural delta (feat/search-simplify, from `release/4.0` `5eeb2a5`):
  Search is one screen (`SearchScreen` 52→262: avatar+title header, inline
  input with no auto-focus, source chips, results/recents sharing one
  miniplayer-clearing list inset; mount hydrate + focus-only hydration retry,
  focus-only Android-back clears the query, blur dismisses the keyboard with
  query/results kept); -`SearchFocusScreen` (overlay, fake bar, back arrow,
  searchFocus props/state, deferred mount/focus effects) and the genre
  surface (-`ExploreGenres`, -`GenreScreen`, -`search/[genre]` route +
  Stack.Screen, -`genre.api`, -`useGenreTracks`, -`genreSongs`
  invalidation + comment + test); setup wizard drops `LASTFM_API_KEY`
  (YouTube field takes `go`+submit, API-key copy singular). Suites 612
  green, `tsc --noEmit` clean, lint 20E/91W (baseline-red, no new errors).
  §7 app/search/server/playback rows refreshed to the tree. Baseline hash
  untouched (full re-baseline stays due as its own commit). Working tree:
  **324 files, 43,958 lines**. Re-baseline on commit.
- Structural delta (feat/search-simplify, review fixes on `b5f8e77`):
  +`miniplayer/constants.ts` (18, import-free leaf: tab-bar offset 56,
  card height 62, list bottom padding 130) used by `MiniplayerScreen` and
  every tab list (search results/recents, library, history, home feed,
  downloads, collection; +`insets.bottom` where the screen lacks bottom
  safe-area handling); recents render blank until hydrated ("No recent
  songs" only after a confirmed-empty read, no spinner); search input
  `mt-2` dropped (24px gap); API-key step copy singular. Suites 612
  green, `tsc --noEmit` clean, lint 20E/91W (baseline-red, no new
  problems). §7 miniplayer/library/history/home/processing/collections/
  search rows refreshed to the tree. Baseline hash untouched (full
  re-baseline stays due as its own commit). Working tree: **325 files,
  43,992 lines**. Re-baseline on commit.
- Structural delta (feat/playlist-shuffle, from `release/4.0` `5eeb2a5`,
  merged with `494e3db`): app-owned playlist shuffle replaces native
  `setShuffleEnabled` (last call site removed; `moveMediaItem(from, to)`
  lands at final index `to` on iOS/Android/web with active-item tracking,
  verified in the vendored 5.13.0 sources + Media3 docs).
  +`playback/utils/playOrder.ts` (506, pure start/toggle/tap planning, move
  sequencing, occurrence resolution, play-order slots/ranks, manual-source
  rule) + test (685, 48); the playlist run gains `songIds` + `playOrder`
  (pending inserts + background resolution follow play ranks;
  `setPlaylistPlayOrder` + `withPlaylistInsertChain` serialize reorders with
  inserts — toggles never cancel/restart downloads); `usePlayer` 1230→1459
  (shuffle-aware `playPlaylist` start, occurrence taps + tap reshuffle,
  move-only `toggleShuffle` reorder core, `stop()` preserves the setting);
  `playlistPendingService` 409→500 + test 574→789 (12→20); drawer 411→457
  (playlist-only shuffle button, drawer taps mirror the play order) with the
  "SHUFFLING FROM" header + flag/label plumbing deleted (helpers 236→233 +
  test 426→424, item 252→243, header 42→40); `CollectionScreen` 621→612
  (identity taps always, random header-Play starts when shuffled) +
  `CollectionAlbumHeader` 234→240 (wired shuffle toggle, local non-mix
  playlists). Suites 668 green, `tsc --noEmit` clean, lint untouched per
  task. Playback tree (§4) + inventory reconciled (76 files, 13,407 lines,
  incl. previously unrecorded rows); collections 8/1,591. Working tree:
  **326 files, 45,689 lines**. Re-baseline on commit.
- Structural delta (feat/playlist-shuffle, follow-up on `e2671cc`): pending
  tracks follow the live order rules (toggle-on shuffles everything ranked
  after current, toggle-off restores the original order, taps put tapped
  first — all over every song, pending included; `playOrder` 506→573 + test
  685→833 (48→54)); Play Next / Add to Queue copies carry unique media ids
  so only the added copy reads manual (`usePlayer` 1459→1508,
  `playbackHelpers` 47→50 + test (58, 3), row highlight by exact live
  identity 243→254, per-copy song correction 141→155); header share/more
  show for remote playlists again (shuffle stays local-only, 240→243);
  mid-load toggles apply once the run is joinable. Suites 677 green,
  `tsc --noEmit` clean, lint untouched per task. Playback 77/13,757 (new
  `playbackHelpers.test.ts` row); collections 8/1,594. Working tree: **327
  files, 46,042 lines**. Re-baseline on commit.
- Structural delta (feat/playlist-shuffle, media-id round on `77a1674`):
  manual media-id format moved to `streamHelpers` (mint + parse + queued
  membership, defined once; 190→234 + test 308→368 (20→25)); radio fill
  dedups by song id so it never commits a manually queued song
  (`smartQueueService` 787→795); tapping a playing manual copy resumes
  instead of inserting + restarting (`usePlayer` 1508→1509 mints via the
  shared format); remaining mediaId↔songId comparisons audited (removals +
  taps stay mediaId-strict by design). Suites 682 green, `tsc --noEmit`
  clean, lint untouched per task. Playback 77/13,870. Working tree: **327
  files, 46,155 lines**. Re-baseline on commit.
- Structural delta (feat/playlist-shuffle, review round on `a1b8cf7`):
  playlist duplicates unhandled (backend unique index: occurrence helpers
  deleted, direct slot lookup, keys are live media ids); pending inserts
  derive positions from the live queue, never ahead of upcoming manuals
  (`pendingInsertPosition`; stale `enqueued` flags + `markEnqueued` deleted,
  `markPlaylistEntryReady` keeps the start-track state flip); background
  downloads re-pick from the current play order (`nextBackgroundPick`);
  reorder core re-arms track sleep timers and publishes queue+index together;
  row highlight is exact-identity when tracked; resume keeps the live manual
  copy's track; nothing-ready starts rebuild the order from the current
  setting; correction fallback keeps the old mediaId/flags; header shuffle
  gains a11y label + selected/disabled (`playOrder` 573→596 + test 833→916
  (54→55), service 500→507 + test 789→906 (20→23), `usePlayer` 1509→1581,
  correction 155→162, row 254→256, header 243→246). Suites 686 green,
  `tsc --noEmit` clean, lint untouched per task. Playback 77/14,181,
  collections 8/1,597. Working tree: **328 files, 46,528 lines** (file count
  corrects the 327 recorded since `77a1674`; drifted `_layout`/home/collection
  route/`serverSwitch`/lyrics rows refreshed to the tree). Re-baseline on
  commit.
- Structural delta (feat/playlist-shuffle, insert-floor fix on `b5f09b9`):
  before-ranked pending entries slot before the current song with no floor
  (manual current anchors on the last playlist song before it); after-ranked
  entries keep the manual-floor rule (`playOrder` 596→635 + test 916→989
  (55→58), service test 906→1031 (23→27): late-start both resolution
  orders + toggle-off). Suites 693 green, `tsc --noEmit` clean, lint
  untouched per task. Playback 77/14,418. Working tree: **328 files,
  46,765 lines**. Re-baseline on commit.
- Structural delta (feat/playlist-shuffle, review fixes on `5d5d6ed`):
  after-ranked inserts search the rank boundary from the manual floor
  (`playOrder` 635→636 + test 989→1038 (58→59), service test 1031→1111
  (27→29)); tap reshuffle reads the setting fresh; empty-queue toggles
  republish the run order with no moves (`usePlayer` 1581→1629). Suites
  696 green, `tsc --noEmit` clean, lint untouched per task. Playback
  77/14,596. Working tree: **328 files, 46,943 lines**. Re-baseline on
  commit.
- Structural delta (feat/list-playback, commit 1: stale errors): a
  superseded `play()`/`playPlaylist()` sets no error, no toast, and clears
  no newer request's pending job (`usePlayer` 388→399, `usePlaylistPlayback`
  633→643: currency checks in both catch blocks, after setup, after the
  stream resolve, in the `onJob` callback, and on queue notifications).
  Suites 699 green, `tsc --noEmit` clean, lint untouched per task. Playback
  83/14,762. Working tree: **333 files, 46,693 lines**. Re-baseline on
  commit.
- Structural delta (feat/list-playback, commit 2: list playback): albums,
  remote collections, and mixes play as a list (from the tapped song
  onwards) through a new list mode that is not radio — no enrichment, no
  re-seed, no trim, unplayed songs never dropped. +`services/listQueueService.ts`
  (486, list runs + serial resolve-ahead + pipeline joining, reusing the
  `playOrder.ts` planners) +`hooks/useListPlayback.ts` (578, `playList` /
  `skipToListIndex` / list shuffle arm) +`store/useListQueueStore.ts` (54,
  waiting-entry statuses for skip + drawer) +`utils/listQueue.ts` (114, row
  payloads incl. mix-never-externalId + tap planner) + test (211, 14); the
  reorder core generalizes to both modes (`playlistReorder` 198→263,
  `applyQueueReorder` + `syncQueuePlayOrderAfterDrawerMove`, playlist path
  behaviour unchanged); new `queueType` `"list"` + `listMeta`
  (`usePlaybackStore` 207→221, types 206→211); skip-next and the drawer
  footer follow waiting entries (utils + tests, drawer 411→418 shows the
  shuffle button for lists and never labels them radio); header controls for
  albums (Play/Now Playing + shuffle; share/more stay hidden for mixes and
  albums); collection taps route mixes + remote through the list path
  (`useCollectionPlayback` 127→107, mix payload builder deleted as
  subsumed); `usePlayer` 399→435 (composition + list-aware replace/stop +
  toggle delegation), `usePlaylistPlayback` 643→650 (clears list state);
  server switch + storage reset cancel list work like radio work. Suites 716
  green, `tsc --noEmit` clean, lint untouched per task. Playback 88/16,447,
  collections 10/1,670, server 39/13,040. Working tree: **338 files,
  48,374 lines**. Re-baseline on commit.
- Structural delta (feat/list-playback, commit 3: continue into radio):
  every list (playlists, albums, mixes, shuffled or not) continues into
  radio when it ends. A transition listener (`hooks/useListQueue.ts` (21),
  mounted in `PlaybackSync` + the headless service) arms the handoff when
  ≤2 list songs remain — seeded recommendations resolving in the background
  while the list keeps its mode and labels — and flips to radio once the
  last list song is current (run killed, identity cleared, cold start when
  arming never landed; native repeat loops the list instead, so repeat-one
  behaves as today). Exclusions by trackKey/youtubeId keep radio from
  repeating list/queue songs; armed commits pin after all list songs
  (planner radio flag + insert cap: `playOrder` 636→685 + test 1038→1170
  (59→65)); handoff decisions pure + tested (`listQueue` 114→272 + test
  211→369 (14→27)); radio starts from lists/playlists now cancel in-flight
  radio work first (`useListPlayback` 578→585, `usePlaylistPlayback`
  650→657 — also closes a stale-commit race); orchestration in the list
  module (`listQueueService` 486→783; `smartQueueService` untouched).
  Suites 735 green, `tsc --noEmit` clean, lint untouched per task. Playback
  89/17,282. Working tree: **339 files, 49,209 lines**. Re-baseline on
  commit.
- Structural delta (feat/list-playback fix round, commit A: windowed list
  resolving + handoff triggers): list mode now resolves only the next
  `LIST_RESOLVE_WINDOW` (3) unplayed songs in play order eagerly — one serial
  loop per run (`listQueueService` 783→862), re-planned from a fresh snapshot
  after every settle; failed entries hold no slot, ready-but-removed entries
  slide past (removing every upcoming song tops up instead of stranding
  playback), in-flight entries are never cancelled, taps join the same
  pipelines. Top-ups fire on transitions (foreground + headless), list taps,
  shuffle toggles (incl. delayed mid-load applies), drawer reorders/removals,
  entry landings and failures. Pure pick + tests (`listQueue` 272→367 + test
  369→518 (27→36)). Drawer "Adding more…" in list mode shows only while an
  entry is resolving/inserting, not merely waiting (`queueDrawerHelpers`
  243→244); skip-next still reads waiting entries (a next song is coming), and
  the handoff seed still walks back past unresolved slots when later songs
  sit outside the window. `play()`'s force-replacement branch now cancels
  in-flight radio work beside the reset (`usePlayer` 435→439), so a handoff
  fetch cannot commit into the new play. The handoff check also runs once a
  run becomes joinable and after a terminal entry failure (start-on-last-
  track, one-track lists, last song failing), via optional deps callbacks
  for playlists (`playlistPendingService` 507→518, `usePlaylistPlayback`
  657→667; no import cycle); the flip refuses to fire with no resolved seed
  (all-start-candidates-failed). `useListPlayback` 585→584 (kick replaced by
  top-ups), drawer 418→425. Suites 744 green, `tsc --noEmit` clean, lint
  untouched per task. Playback 89/17,646. Working tree: **339 files,
  49,573 lines**. Re-baseline on commit.
- Structural delta (feat/list-playback fix round, commit B: repeat-one flip
  + row-wide exclusions): native repeat no longer blocks the radio flip
  when the current song is a radio commit (repeat-one on a list song or a
  manual pick still stays list-locked) — pure classify + block rule with
  tests (`listQueue` 367→429 + test 518→625 (36→45), `listQueueService`
  862→901). Handoff exclusions now union the track map with EVERY row
  identity of the list/playlist (songId/youtubeId/trackKey, resolved or
  not; the matcher also honors a recommendation's songId when present):
  rows ride on the runs (`rowIdentities` on both run types,
  `playlistPendingService` 518→527 via a type-only import, hooks
  584→589 / 667→672 pass them at start). Suites 753 green, `tsc --noEmit`
  clean, lint untouched per task. Playback 89/17,873. Working tree:
  **339 files, 49,800 lines**. Re-baseline on commit.
- Structural delta (feat/album-search, iTunes album search): +`search/components/AlbumListCard.tsx`
  (89, 64px album rows with no gestures/queue/drawer; tap opens the remote collection)
  +`search/utils/itunesHelpers.test.ts` (81, 4 tests); `types` 47→61 (`ItunesAlbumResult` +
  `SearchEntity`), `itunesHelpers` 16→33 (pure album mapper), `itunes.api` 43→66
  (`searchItunesAlbums`, entity=album, no YTM fallback), `useSearchQuery` 32→48 (entity
  param, per-entity query keys), `SearchSourceChips` 52→93 ("Default"→"iTunes" + Songs/Albums
  filter, hidden on YTM), `SearchScreen` 263→298 (searchType state, album rows/empty-state/
  placeholder, album → remote collection). Search tree (§4) + inventory reconciled (27 files,
  1,867 lines); §7 refreshed to the true tree (absorbs prior-task drift in app/components/
  playback/processing/profile/server/settings/home/library/about; §4 outside search awaits the
  due re-baseline). Suites 764 green, `tsc --noEmit` clean, lint clean on touched files.
  Working tree: **340 files, 50,278 lines**. Re-baseline on commit.
- Structural delta (feat/artist-search, iTunes artist discovery): +`search/components/ArtistListCard.tsx`
  (65, 64px non-interactive artist rows: circular avatar + `Artist • genre` subtitle, no tap
  affordance); `types` 61 (SearchEntity + `artist`, `ItunesArtistResult` metadata optional),
  `itunesHelpers` 33→48 (pure artist mapper), `itunes.api` 66→89 (`searchItunesArtists`,
  entity=musicArtist, no YTM fallback), `useSearchQuery` 48→51 (artist branch, per-entity keys),
  `SearchSourceChips` 93→108 (+Artists pill, explicit selection checks), `SearchScreen` 298→306
  (artist rows/empty-state/placeholder), `itunesHelpers.test` 81→131 (7 tests). Search tree (§4) +
  inventory reconciled (28 files, 2,046 lines). Suites 767 green, `tsc --noEmit` clean, lint clean
  on touched files. Working tree: **341 files, 50,457 lines**. Re-baseline on commit.
- Structural delta (feat/artist-page, Artist detail page): +`src/features/artist/` slice (14 files,
  1,876: types, pure `artistHelpers` + test (25 tests), `artist.api` (iTunes Lookup catalog +
  resolve-by-name + fail-open Deezer enrichment), `useArtist` hooks (30min stale), hero/sticky
  header/song-row/top-songs/discography/related/skeleton components, `ArtistScreen`) +`app/(tabs)/
  search/artist/[id].tsx` route (5) registered in the search nested Stack (`_layout` 16→17);
  `ArtistListCard` 65→88 (tap opens Artist page), `SearchScreen` 306→316 (`handleArtistPress`),
  `CollectionScreen` 361→370 (`from=artist` tab-switch back + 3 zero-behavior lint fixes).
  §4 tree + §5 boundaries + inventory reconciled (artist 14/1,876, app 27/1,139, search 28/2,079,
  collections 10/1,679). Suites 792 green, `tsc --noEmit` clean, lint clean on touched files.
  Working tree: **356 files, 52,381 lines**. Re-baseline on commit.
- Structural delta (feat/artist-page follow-up, chip hierarchy + Deezer artist search):
  +`search/api/deezerSearch.api.ts` (27, `searchDeezerArtists`) +`search/utils/deezerHelpers.ts`
  (32, pure Deezer → row mapper) +`deezerHelpers.test.ts` (75, 4 tests); `types` 61 (row source +
  `deezer`), `useSearchQuery` 51→56 (entity-first keys, Deezer→iTunes artist fallback),
  `SearchSourceChips` 108→110 (entity row primary, source row Songs-only), `SearchScreen` 316→325
  (ungated mode flags, Deezer rows resolve-by-name with portrait on frame 1). Search tree (§4) +
  inventory reconciled (31 files, 2,229 lines). Suites 796 green, `tsc --noEmit` clean, lint clean
  on touched files. Working tree: **359 files, 52,531 lines**. Re-baseline on commit.
- Structural delta (feat/playlist-ondemand-library, on-demand playlist downloads + Library
  redesign): the backend no longer starts downloads at playlist load, so pending playlist
  tracks (`streamUrl: ''` + `jobId` marker, no live job) start their downloads on demand via
  `resolveStream({ songId })` — 'ready' inserts with no polling, 'job' registers + polls with
  a run-scoped `shouldAbort` threaded through `resolveStream` (`playbackApi` 99→102). The
  service stays dependency-light: `pollJob` dep replaced by `resolveDownload(songId,
  { shouldAbort, onJob })`, `registerJob` kept (threaded pre-poll `onJob`), entries and
  in-flight downloads keyed by `songId` (`jobId` dropped from entry/input/run maps).
  Background resolution is a windowed single loop reusing the list planner
  (`PLAYLIST_RESOLVE_WINDOW` (5) in `listQueue`
  429→437; service 527→640 + test 1111→1372 (29→34: width, advance, out-of-window tap, ready
  skip, abort, shuffle)): only the next 5 unplayed songs in current play order resolve eagerly,
  one at a time; beyond-window entries stay pending with no network call. Top-ups mirror the
  list hooks: playlist start, transitions (`listQueueService` 901→913: playlist branch tops up
  like the list branch), taps, shuffle toggles (`usePlaylistPlayback` 672→702: pending-job
  pointer moves from the track marker to `onJob`), drawer reorders (`playlistReorder` 263→266)
  and removals (drawer 425→427), entry landings/failures. Orphaned `nextBackgroundPick`
  removed (`playOrder` 685→654 + test 1170→1155 (65→63)). Library: `-LibraryFavoritesCard`
  (54); Favorites renders first in the same list via pure `orderFavoritesFirst`
  (+`utils/favoritesFirst.ts` 54 + test 74, 7 tests), heart tile in `PlaylistArtwork` 56→66,
  no long-press menu on Favorites, Share item removed, compact empty hint under a lone
  Favorites (`LibraryScreen` 264→268, `LibraryEmptyState` 35→67, items 46→50 / 40→44,
  skeleton 33→30). Suites 810 green, `tsc --noEmit` clean. Library tree (§4) + inventory
  reconciled (16 files, 1,347 lines); playback 92/18,441; §7 absorbs +41 pre-existing artist
  drift from `release/4.0`. Working tree: **360 files, 53,086 lines**. Re-baseline on commit.
- Structural delta (feat/playlist-ondemand-library, playlist sharing): backend sharing
  contract implemented. `Playlist`/`PlaylistWithSongs` gain `shareId: string|null`; create
  payload split (`CreatePlaylistPayload`, no `isPublic` — creates land private) while update
  keeps it; `libraryApi` gains `previewSharedPlaylist` + `saveSharedPlaylist` (`types` 54→92,
  `api` 70→91). `SHARE_LINK_BASE` moved song → neutral `src/lib/shareLinkBase.ts` (7; no new
  boundary crossing) with a relative-import note (tsc never rewrites `@/` in test emit).
  New pure `library/utils`: `playlistShareLink` (87: build/validate/parse https + sonic://
  forms, loose `/p/<id>` intent mapper) + test (140, 11 tests), `shareErrors` (62: code/status
  readers + action messages) + test (105, 8 tests), `sharePlaylist` (44: native sheet).
  Global error toast stays silent for sharing failures: URL suppression for
  `/playlist/shared/*` + code suppression for `SHARING_*`/`SHARE_NOT_FOUND` on the shared
  PATCH URL (`requestPolicy` 87→111 + test 182→224 (13→15), `apiClient` 368→372). Library
  long-press gains Share (sheet for public, publish dialog for private, 0-song toast without
  calling) + Stop sharing; publish uses the returned `shareId` (`LibraryScreen` 268→349,
  +`SharePlaylistDialog` 69). `AddPlaylistModal` drops the create-mode Public switch; edit
  mode keeps it relabelled "Public link" + hint, mapped failure toasts at both edit call
  sites (modal 196→198, `useCollectionActions` 218→222; `Collection`/`mapPlaylistToCollection`
  thread `shareId`). Receiving: `/(tabs)/p/[id]` route (10) + tab registration rendering
  `SharedPlaylistScreen` (350: id validation, preview query, collage hero, static track rows,
  save → invalidate + replace to the new collection), `+native-intent.ts` (22) rewriting
  `sonic://playlist/<id>` → `/p/<id>`; logged-out links behaved like song links (/login, then
  /home — not stuck, target not preserved; superseded by the deep-link target fix below).
  Suites 831 green, `tsc --noEmit` clean. Sections
  reconciled: app 29/1,172, api 3/707, collections 10/1,686, library 23/2,347, lib 5/241,
  song 4/434; §4 absorbs the stale features header (19/277 → true 20/308). Working tree:
  **370 files, 54,205 lines**. Re-baseline on commit.
- Structural delta (feat/playlist-ondemand-library, detail-screen share fix): the playlist
  detail Share paths (More-drawer item + header button) used the dead `MEDIA_URL`
  playlist link. Both now run one pure decision (+`collections/utils/playlistShareAction`
  47 + test 103, 5 tests): system playlists hide Share; 0 songs toasts without calling;
  public + shareId opens the sheet (owner or reshare); owner-private (or stale) confirms
  publishing (PATCH, collection refetch, sheet with the returned id, mapped errors);
  non-owner private keeps the legacy toast. The header delegates via props (no link
  building of its own); remote/albums/mixes never reach these branches (remote is always
  type 'album'). Old `MEDIA_URL` playlist path removed from both copies (only the
  remote-song card keeps `MEDIA_URL`). `useCollectionActions` 222→280, header 246→224,
  `CollectionScreen` 370→386 (dialog render + header props); `SELF_HOST_IMPACT` share rows
  corrected. Suites 836 green, `tsc --noEmit` clean. Collections reconciled (12/1,888).
  Working tree: **372 files, 54,407 lines**. Re-baseline on commit.
- Structural delta (feat/playlist-ondemand-library, deep-link target fix): shared
  playlist/song links lost their target in the boot/auth guards (logged-out/expired boots
  bounced `/p` → `/login`, and the post-login redirect went to hard-coded `/home`).
  `+native-intent.ts` (22→36) now records `/p/<id>` + `/song/<id>` targets at URL-parse
  time (initial + warm) in neutral `src/lib/deepLinkTarget.ts` (98: extractor for
  https/sonic/bare forms with query preserved + pending slot) + test (123, 11 tests);
  `authGuardAction` lands on the pending target instead of `/home`, and the new pure
  `consumePendingTarget` keeps it through setup/auth-init/Login and consumes it on use or
  settle (`setupNavigation` 379→418, test 1287→1472 with §13: 45→51 tests, barrel +1;
  `_layout` 537→555 wires get/consume with one typed-routes escape in `dispatchNav`;
  `planSetupCompletion` narrowed to its literal return). Single-owner redirect rules and
  the setup-wizard flow are untouched; logged-out links now land on the link after login.
  Suites 853 green, `tsc --noEmit` clean. Sections reconciled: app 29/1,204, lib+css
  8/521, server 40/13,309 (absorbs a 19-line pre-existing header slip). Working tree:
  **374 files, 54,885 lines**. Re-baseline on commit.
- Structural delta (feat/playlist-ondemand-library, modal polish + Favorites delete
  guard): `Input` gains `underlineColorAndroid="transparent"` + amber selection/cursor
  + visible dark placeholder (`input` 29→40; search field same fix, 325→328; auth/server
  callers unchanged — explicit props win). `AddPlaylistModal` restyled to the Delete-dialog
  language (card, rounded-2xl, centered header, equal footer buttons, app-idiom labels,
  shared field styling, name 150 / description 255 maxLength + near-limit counter,
  keyboard-safe scroll, create-only autofocus, tidy Public row hidden for system; 198→234
  +`library/utils/playlistFormLimits` 30 + test 53, 5 tests). `SharePlaylistDialog`
  rebuilt on shared `ConfirmDialog` (69→37; dialog gains amber + pending support, 66→78;
  existing call sites unaffected). Delete is never offered for Favorites:
  +`library/utils/playlistGuards` 27 + test 57, 5 tests (`canDeletePlaylist` gates the
  Library menu + both confirm handlers, which refuse to run); the collection drawer hides
  Edit/Delete for Favorites and Share resolves Favorites by id-or-flag
  (`useCollectionActions` 280→297; `LibraryScreen` 349→359). Suites 863 green,
  `tsc --noEmit` clean. Sections reconciled: components 24/2,584 (absorbs a 10-line
  pre-existing header slip: true HEAD was 2,561), collections 12/1,905, library 27/2,528,
  search 31/2,232. Working tree: **378 files, 55,109 lines**. Re-baseline on commit.
- Structural delta (feat/playlist-ondemand-library, Favorites shares + modal size
  restore): Favorites shares and edits like every playlist — only Delete stays
  withheld. `playlistShareAction` drops the 'hide' branch + `isSystem` input (43,
  test 86, 4 tests); the Library long-press menu opens for Favorites (Share/Edit/
  Stop-sharing, Delete still gated + confirms refuse); the collection drawer shows
  Share + Edit for the owner on Favorites with no Delete; the edit form shows the
  Public switch for system playlists but keeps NAME read-only ("Favorites can't be
  renamed") and never sends it (`useCollectionActions` 297→284). `AddPlaylistModal`
  restored to the original size (full-width card, original field heights, description
  min-h 80, no ScrollView/max-h: the scrollbar was the multiline TextInput's native
  Android indicator past its height cap — the box now grows unbounded with text,
  maxLength bounding it — 234→237). Share dialog unchanged (already scrollbar-free).
  Suites 862 green, `tsc --noEmit` clean. Sections reconciled: collections 12/1,871,
  library 27/2,531. Working tree: **378 files, 55,078 lines**. Re-baseline on commit.
- Structural delta (feat/collection-redesign, on `7f1daab`): +`CollectionSkeleton`
  (126, static loading skeleton); Collection page redesign — top-anchored
  artwork-tint wash (`primary`, 460pt), skeleton loading with on-screen Back in
  loading/error states, immediate-paint hero (amber Play/Pause/Resume pill,
  description + Public/Private pill + year/genre meta, Favorites heart tile),
  touch-safe scrolled Play/Pause in the sticky header, album track-number rows
  + durations + row-drawer close fixes, remote-album Share link
  (`useCollectionActions` 284→302; header 224→249, row 239→294, sticky 186→258,
  screen 386→445). `tsc --noEmit` clean; node suites 897 green; lint clean on
  `src/features/collections`. §7 refreshed in full from `wc -l` (absorbs
  pre-existing drift in app/components/library/search/playback et al.):
  collections 13/2,226. Working tree: **384 files, 56,759 lines**.
  Re-baseline on commit.
- Polish (feat/collection-redesign, on `31ea20e`): hero artwork
  `min(0.62·width, 280)` (header + skeleton), non-blanking arrival settle
  (cover 0.45→1; reduced-motion settled), artwork-accented buttons via
  `controlTintFor` + `tinycolor.mostReadable` (amber fallback; hero pill,
  sticky circle, active shuffle), plain-`ScrollView` loading state, sticky
  Play optical `ml-0.5` (header 249→324, sticky 258→265, screen 445→462).
  `tsc --noEmit` clean; suites 897 green; lint clean on collections.
  Working tree: **384 files, 56,858 lines**. Re-baseline on commit.
- Fixes (feat/collection-redesign, on `ac447a4`): artwork accent no longer
  falls back to amber — `controlTintFor` as-is, neutral `#2a2a2a` while
  extracting, headers animate neutral→accent ~200ms (cache hits settled),
  palette warmed in `useCollection` on data arrival; remote-album share
  failures toast; loading skeleton wrapped as an accessible progressbar;
  hero/sticky controls bound to the INSTALLED queue via pure
  `deriveCollectionControlState` (+test; pending = busy/no-op, installed =
  `currentTrack !== null` on meta match). Header 324→354, sticky 265→296,
  screen 462→478, `useCollection` 164→170. Suites 902 green, lint clean on
  collections. Working tree: **386 files, 57,103 lines**. Re-baseline on commit.
- Regression fix (feat/collection-redesign, on `c14c931`):
  `deriveCollectionControlState` pending branch now returns `idle` when
  status is `error`/`idle` (startup-failure/dead-service leaves meta set,
  no track installed) so Play retries instead of a stuck disabled Loading;
  stale `playing`/`loading` stay `pending` (util 51→61, test 109→137,
  6 tests). Suites 903 green. Working tree: **386 files, 57,141 lines**.
  Re-baseline on commit.
- Rename/share cleanup (chore/rename-share-cleanup, on `ce61675`):
  +`lib/shareLink.ts` (62) + `shareLink.test.ts` (79) — link-only share
  payload (`shareLinkOnly()`: Android `message` + item title, iOS `url` +
  title, never both) routed through `shareSong`/`sharePlaylist`/
  `HorizontalSongCard` album share/`useCollectionActions` remote-album
  share; app display name `Sonic` → `Sonic Music` (`app.json` `name` +
  user-visible brand strings; slug/scheme/package/host unchanged);
  build-time server seed removed (`BAKED_SERVER_URL` and the
  `EXPO_PUBLIC_API_URL`/`EXPO_PUBLIC_MEDIA_URL` reads gone;
  `BASE_URL`/`MEDIA_URL` start undefined, media always follows the active
  server, first-launch setup field empty). Working tree: **388 files,
  57,244 lines**. Re-baseline on commit.
- Share-itunes-id (feat/share-itunes-id, on `2d0bee9`): behavior-only
  edits, no files added/moved — ytm song share links carry a valid iTunes
  id as preview-only `&it=` when the row already holds both ids (the
  YouTube id stays the identity; the app ignores `it` and malformed
  values are dropped at deep-link capture); `shareLink` 75→107 (+test
  138→190, 15 tests), `shareSong` 35→38, `deepLinkTarget` 108→128 (+test
  149→193, 16 tests); PlayerScreen + collection `SongListCard` already
  pass both fields, the Cleaned/History/Artist song rows now pass both
  source-aware but hold a single identity today (no lookups, no invented
  ids). Suites 916 green, `tsc --noEmit` clean. Working tree: **388
  files, 57,414 lines**. Re-baseline on commit.
- Scope note: `node_modules/`, `.git/`, `.expo/` are excluded. `.env` is local and gitignored (1 line).
- Companion docs: `AGENTS.md`, `docs/ARCHITECTURE_AUDIT.md`, `docs/SELF_HOST_IMPACT.md`, `docs/contracts/`, `docs/decisions/`.

## 1. Top-level layout

| Path | Responsibility |
|------|---------------|
| `src/` | All application source (routes, features, shared UI, API client, styles) |
| `assets/` | Fonts (`ClashDisplay`, `Satoshi`), images (auth/maintenance art), platform icons, `version.json` (OTA version) |
| `docs/` | Agent + architecture documentation (audit, impact list, this reference, inventory, contracts, decisions, skills, tooling) |
| `app.json` | Expo config: name/slug/version, scheme, icons, splash, plugins, Android intent filters, OTA channel |
| `package.json` | Deps, Expo scripts (broken pre-hooks removed 2026-12-20 — see `docs/TOOLING.md`) |
| `eas.json` | EAS build profiles (development / preview / production APK) |
| `tsconfig.json` | Strict TS, `@/*` → `src/*`, excludes `ditched/` |
| `tsconfig.test.json` | node:test compile config (`tsc -p tsconfig.test.json`); standalone because the expo base cannot emit node CJS |
| `babel.config.js` | `babel-preset-expo` + NativeWind + Reanimated plugin; strips `console` in production |
| `metro.config.js` | Expo Metro + NativeWind (`src/global.css`, `inlineRem: 16`) |
| `tailwind.config.js` | NativeWind preset, shadcn-style tokens, font families |
| `components.json` | shadcn registry aliases (`@/components`, `@/lib/utils`, …) |
| `eslint.config.js` | Expo flat ESLint config, ignores `dist/*` |
| `AGENTS.md` | Primary agent entry point |
| `PR_DESCRIPTION.md` | Deleted (docs refresh, 2026-12-20). Described a dead architecture; see git history. |
| `README.md` | Project overview, features, backend connection, run/build commands. |

Directories that intentionally DO NOT exist: `android/`, `ios/` (managed prebuild via `expo run:*` / EAS),
`scripts/` (formerly referenced by the removed broken npm hooks), `patches/` (referenced by `postinstall`), any test directory.

## 2. Entry points

| Entry | File | Role |
|-------|------|------|
| JS entry | `package.json` main `expo-router/entry` | Expo Router bootstrap |
| Root layout | `src/app/_layout.tsx` | Providers, `VersionGuard`, `ServerGuard`, `AuthGuard`, `Stack`, `setupPlayer()` (via `ServerGuard`), background handler registration |
| Default route | `src/app/index.tsx` | Renders null; `ServerGuard`/`AuthGuard` own boot routing (single owner per redirect) |
| Auth group | `src/app/(auth)/_layout.tsx` + `login.tsx` + `signup.tsx` + `server-setup.tsx` + `setup-wizard.tsx` | Unauthenticated stack (setup screens live here so setup stays routable) |
| Tabs group | `src/app/(tabs)/_layout.tsx` | Custom tab bar (Home, Search, Library, Processing) + hidden routes |
| Home nested | `src/app/(tabs)/home/_layout.tsx` | Feed/Recents `Tabs` (`TabHeader` top tabBar, lazy, freezeOnBlur off; `index`, `recents`) |
| Search nested | `src/app/(tabs)/search/_layout.tsx` | Nested stack (`index` only) |
| Player modal | `src/app/player.tsx` | Full-screen modal player |
| Notification tap | `src/app/notification.click.tsx` | Bounces `sonic://notification.click` to `/player` |
| OTA version | `assets/version.json` | `otaVersion` compared against remote config |

## 3. Configuration and native project locations

| Concern | Location | Notes |
|---------|----------|-------|
| App identity/icons/splash | `app.json` | Version `3.0.0`, Android `versionCode` 5 / package `com.itsishandev.sonic`, iOS `buildNumber` 5 |
| Deep links | `app.json` `android.intentFilters` + `scheme: sonic` | Host `music-sonic.vercel.app`; in-app resolver `src/features/song/` |
| OTA updates | `app.json` `updates.url` + `assets/version.json` | Channel via `extra.eas.projectId`; gate logic in `src/features/app-validations/` |
| Build profiles | `eas.json` | No local credentials in repo |
| Env (build-time) | — | No build-time server env vars; the server is entered in the app at first launch and stored on-device |
| TS paths | `tsconfig.json` | `@/*` alias; strict mode |
| Native projects | ABSENT (generated) | `expo run:android` / `expo run:ios` prebuild; `android/` + `ios/` gitignored |
| Icons/splash art | `assets/images/sonicIcons/{android,ios,web}/` | `xxxhdpi` foreground used for splash; `AppIcon~ios-marketing.png` for iOS |

## 4. Complete `src` tree (baseline)

Line counts per file are in `docs/FILE_INVENTORY.md`. Structure:
```text
src/
├── api/                          # shared network layer (3 files)
│   └── apiClient.ts              # axios instance, BASE_URL/MEDIA_URL (runtime-settable), token + device interceptors, 401 queue, toasts
├── app/                          # expo-router routes: thin wrappers + layouts (29 files)
│   ├── _layout.tsx               # RootLayout: providers, guards (Version/Server/Auth), Stack, player setup
│   ├── index.tsx                 # default → /login redirect
│   ├── player.tsx                # → PlayerScreen (full-screen modal)
│   ├── notification.click.tsx    # notification tap → /player redirect
│   ├── +native-intent.ts         # sonic://playlist/<id> → /p/<id> redirect + /p/, /song/ target capture
│   ├── (auth)/
│   │   ├── _layout.tsx           # auth stack (login, signup, server-setup, setup-wizard)
│   │   ├── login.tsx             # → LoginScreen
│   │   ├── signup.tsx            # → SignupScreen
│   │   ├── server-setup.tsx      # → ServerSetupScreen (first-launch entry + Login review)
│   │   └── setup-wizard.tsx      # → SetupWizardScreen (first-launch backend setup)
│   ├── (tabs)/
│       ├── _layout.tsx           # custom tab bar + hidden detail routes + MiniplayerScreen (authenticated only)
│       ├── library.tsx           # → LibraryScreen
│       ├── home/
│       │   ├── _layout.tsx       # feed/recents Tabs (TabHeader top tabBar)
│       │   ├── index.tsx         # → HomeFeedScreen (+ play wiring)
│       │   └── recents.tsx       # → HistoryScreen
│       ├── search/
│       │   ├── _layout.tsx       # nested stack shell (index + artist/[id])
│       │   ├── index.tsx         # → SearchScreen (single screen)
│       │   └── artist/[id].tsx   # → ArtistScreen (id or 'resolve' + name)
│       ├── collections/
│       │   └── [id].tsx          # → CollectionScreen (hidden tab)
│       ├── song/
│       │   └── [id].tsx          # → SongDeepLinkRouteScreen (hidden tab)
│       ├── p/
│       │   └── [id].tsx          # → SharedPlaylistScreen (hidden tab)
│   ├── settings/
│   │   ├── index.tsx         # → SettingsScreen (root stack, slide_from_right)
│   │   ├── account.tsx       # → ProfileScreen
│   │   └── server.tsx        # → ServerManagementScreen
│   └── about/
│       └── developers.tsx    # → DeveloperScreen (root stack)
├── components/                   # shared UI (21 files)
│   ├── AnimatedPressable.tsx     # reanimated pressable primitive
│   ├── AudioWave.tsx             # audio waveform visual
│   ├── useKeyboardAwareScroll.ts # Android focus-scroll hook (auth + server)
│   ├── GradientText.tsx          # masked-view gradient text (used by library headers)
│   ├── MarqueeText.tsx           # overflow-only UI-thread text marquee
│   ├── marqueeDecision.ts        # marquee overflow decision (+ .test.ts)
│   ├── RemoteSongListCard.tsx    # swipeable song row (gesture-handler + haptics)
│   ├── SectionTabs.tsx           # generic segmented tab switcher
│   └── ui/                       # shadcn-style primitives over @rn-primitives (15 files)
│       ├── alert-dialog.tsx  avatar.tsx  button.tsx  card.tsx  confirm-dialog.tsx
│       ├── dialog.tsx  dropdown-menu.tsx  header-menu.tsx  icon.tsx  input.tsx
│       ├── native-only-animated-view.tsx  progress.tsx  skeleton.tsx  tabs.tsx  text.tsx
├── lib/                          # cross-cutting helpers (7 files)
│   ├── theme.ts                  # THEME + NAV_THEME (dark forced in practice)
│   ├── utils.ts                  # cn() (clsx + tailwind-merge)
│   ├── tabTransitions.ts         # tested tab-transition stops + active-tab derivation (+ .test.ts)
│   ├── shareLinkBase.ts          # SHARE_LINK_BASE (neutral home for song + playlist links)
│   ├── deepLinkTarget.ts         # pending link-target extractor + slot (+ .test.ts)
├── global.css                    # NativeWind entry (59 lines)
└── features/                     # vertical feature slices (20 features, 314 files)
```
```text
src/features/
├── Toast/                        # global toast system (3 files)
│   ├── components/ToastProvider.tsx   # pill-style provider + useToastContext
│   ├── hooks/useToast.tsx             # useToast() + withToast() helpers
│   └── utils/toastSingleton.tsx       # toastImperative singleton for non-React call sites
├── about/                        # developer info (2 files)
│   ├── screens/DeveloperScreens.tsx
│   └── utils/developersSocials.tsx    # SOCIALS link list
├── app-validations/              # version/maintenance/OTA gates (7 files)
│   ├── hooks/useVersionCheck.ts
│   ├── screens/MaintenanceScreen.tsx  screens/OTAUpdateScreen.tsx  screens/UpdateScreen.tsx
│   ├── services/versionService.ts     # GitHub Raw config, checkAppVersion()
│   ├── services/versionService.test.ts  # node:test: timeout + cache fallback
│   └── store/versionStore.ts
├── artist/                       # artist detail page (14 files)
│   ├── index.ts  types/index.ts  api/artist.api.ts  hooks/useArtist.ts
│   ├── utils/artistHelpers.ts (+ .test.ts)  # fan counts, chunking, Deezer match, release sort, Lookup mappers
│   ├── components/ArtistHero.tsx  components/ArtistStickyHeader.tsx  components/ArtistSongRow.tsx
│   ├── components/ArtistTopSongsSection.tsx  components/ArtistDiscographySection.tsx
│   ├── components/ArtistRelatedSection.tsx  components/ArtistSkeleton.tsx
│   └── screens/ArtistScreen.tsx
├── artwork-colors/               # artwork palette extraction (3 files)
│   ├── index.ts  hooks/useArtworkColors.ts  services/artworkColorService.ts
├── auth/                         # authentication (21 files)
│   ├── index.ts
│   ├── api/auth.api.ts  api/auth.types.ts
│   ├── components/AuthFooter.tsx  components/AuthHeader.tsx
│   ├── hooks/useAuth.ts  hooks/useLogin.ts  hooks/useSignup.ts
│   ├── screens/LoginScreen.tsx  screens/SignupScreen.tsx
│   ├── store/authStore.ts
│   └── utils/historyToken.ts  utils/historyTokenPolicy.ts  utils/historyTokenPolicy.test.ts
│       utils/pendingAdminToken.ts  utils/pendingAdminToken.test.ts  utils/refreshError.ts
│       utils/tokenManager.ts  utils/tokenStorage.ts  utils/validation.ts  utils/validation.test.ts
├── collections/                  # unified album/playlist detail (15 files)
│   ├── index.ts  types.ts
│   ├── api/collections.api.ts         # fetchRemoteAlbum (iTunes lookup)
│   ├── components/CollectionAlbumHeader.tsx  components/CollectionSkeleton.tsx
│   ├── components/SongListCard.tsx  components/StickyCollectionHeader.tsx
│   ├── hooks/useCollection.ts         # remote-vs-local unification + mapping
│   ├── hooks/useCollectionPlayback.ts   # Play all + song-press handling
│   ├── hooks/useCollectionActions.tsx   # rename/delete/remove/share
│   ├── utils/playlistShareAction.ts (+ .test.ts)  # detail share decision
│   ├── utils/collectionControlState.ts (+ .test.ts)  # installed-queue control derivation
│   └── screens/CollectionScreen.tsx
├── drawer/                       # global bottom sheet (5 files)
│   ├── index.tsx                      # BottomSheetProvider + re-exports
│   ├── components/GlobalBottomSheet.tsx  components/OptionsDrawer.tsx
│   ├── hooks/useDrawer.ts             # useBottomSheet()
│   └── store/drawerStore.ts
├── history/                      # listening history (5 files)
│   ├── types.ts  api/historyApi.ts  hooks/useHistory.ts
│   ├── components/HistorySongCard.tsx  screens/HistoryScreen.tsx
├── home/                         # home feed tab (17 files)
│   ├── index.ts  types/index.ts  api/feed.api.ts  hooks/useFeedSections.ts
│   ├── utils/homeFeed.ts (+ .test.ts)  utils/homeSectionStorage.ts
│   ├── screens/HomeFeedScreen.tsx
│   └── components/ContinueListeningCard.tsx  components/FeedSection.tsx
│       components/FeedSkeleton.tsx  components/HomeFeedHeader.tsx
│       components/HorizontalSongCard.tsx  components/TabHeader.tsx
│       components/MadeForYouSection.tsx  components/MixCard.tsx
│       components/BecauseYouPlayedSection.tsx
├── library/                      # playlists + sharing (27 files)
│   ├── index.ts  types/index.ts  api/library.api.ts  hooks/useLibrary.ts
│   ├── screens/LibraryScreen.tsx  screens/SharedPlaylistScreen.tsx
│   ├── utils/favoritesFirst.ts (+ .test.ts)  # Favorites-first ordering
│   ├── utils/playlistShareLink.ts (+ .test.ts)  # /p/ link build/parse/intent map
│   ├── utils/shareErrors.ts (+ .test.ts)  # sharing code readers + messages
│   ├── utils/sharePlaylist.ts  # native share sheet for playlists
│   ├── utils/playlistFormLimits.ts (+ .test.ts)  # form caps + counter rule
│   ├── utils/playlistGuards.ts (+ .test.ts)  # canDeletePlaylist Favorites veto
│   └── components/AddPlaylistModal.tsx  components/AddToPlaylistDrawer.tsx
│       components/DeletePlaylistDialog.tsx  components/LibraryEmptyState.tsx
│       components/LibraryHeader.tsx  components/LibrarySkeleton.tsx
│       components/PlaylistArtwork.tsx  components/PlaylistGridItem.tsx
│       components/PlaylistListItem.tsx  components/SharePlaylistDialog.tsx
├── lyrics/                       # synced/plain lyrics in the player (18 files)
│   ├── index.ts  types/index.ts  api/lyricsApi.ts  api/lyricsKeys.ts
│   ├── hooks/useLyrics.ts  store/useLyricsViewStore.ts
│   ├── utils/findActiveLineIndex.ts (+ .test.ts)  utils/lyricsTheme.ts (+ .test.ts)  utils/settleDecision.ts (+ .test.ts)
│   └── components/LyricsView.tsx  components/SyncedLyrics.tsx
│       components/ActiveLineTracker.tsx  components/PlainLyrics.tsx
│       components/LyricsStates.tsx  components/LyricsToggleButton.tsx
├── miniplayer/                   # persistent mini player (3 files)
│   ├── constants.ts              # layout metrics leaf (tab-bar offset, card height, list padding)
│   ├── hooks/useMiniplayerSwipe.ts  # UI-thread text-block swipe (next/previous)
│   └── screens/MiniplayerScreen.tsx
├── playback/                     # audio engine + queue + radio + lists (92 files, largest slice)
│   ├── index.ts  types/index.ts  utils/playbackHelpers.ts  utils/streamHelpers.ts
│   ├── utils/queueDrawerHelpers.ts  utils/resolvePayload.ts  utils/correctionResult.ts
│   ├── utils/extractYoutubeId.ts  utils/correctionCaches.ts  utils/skipAvailability.ts
│   ├── utils/queueSnapshotCache.ts (+ .test.ts)  utils/seekHold.ts (+ .test.ts)
│   ├── utils/playerGradient.ts (+ .test.ts)  utils/songArtworkUri.ts
│   ├── utils/playOrder.ts (+ .test.ts)  # app-owned shuffle planning
│   ├── utils/cacheSize.ts (+ .test.ts)  # cache-size options/parse + labels
│   ├── utils/listQueue.ts (+ .test.ts)  # list-mode payloads + tap planning + resolve windows
│   ├── utils/*.test.ts (streamHelpers, queueDrawerHelpers, resolvePayload)
│   ├── utils/*.test.ts (correctionResult, extractYoutubeId, correctionCaches)
│   ├── utils/*.test.ts (skipAvailability, playbackHelpers)
│   ├── api/index.ts  api/playback.api.ts  api/playbackApi.ts  api/recommendationApi.ts
│   ├── api/recommendParams.ts  api/recommendParams.test.ts
│   ├── hooks/index.ts  hooks/usePlayer.ts  hooks/useProgressSyncAuth.ts  hooks/useSmartQueue.ts
│   ├── hooks/useQueueActions.ts  hooks/usePlaylistPlayback.ts  hooks/useTransport.ts
│   ├── hooks/useListPlayback.ts  # album/remote/mix list playback
│   ├── hooks/useListQueue.ts  # continue-into-radio transitions
│   ├── hooks/useSkipNextState.ts  hooks/useSkipPreviousState.ts
│   ├── hooks/useQueueSnapshotPrewarm.ts  hooks/useColorPrewarm.ts
│   ├── screens/PlayerScreen.tsx
│   ├── services/index.ts  services/jobResolver.ts  services/jobCancellation.ts
│   ├── services/nativeSync.ts (+ .test.ts)  services/playlistPendingService.ts (+ .test.ts)
│   ├── services/rateLimit.ts (+ .test.ts)  services/playerSetup.ts  services/cacheSizeStorage.ts
│   ├── services/pollingResolver.ts  services/repeatManager.ts
│   ├── services/smartQueueService.ts  services/songCorrectionService.ts
│   ├── services/trackPlayerService.ts  services/queueLock.ts (+ .test.ts)
│   ├── services/playlistReorder.ts  # shared move-only reorder core
│   ├── services/listQueueService.ts  # list-mode runs + resolve-ahead
│   ├── store/index.ts  store/useJobStore.ts  store/usePlaybackStore.ts  store/useSmartQueueStore.ts
│   ├── store/useListQueueStore.ts
│   └── components/index.ts  components/BlurredBackdrop.tsx  components/FixSongDrawer.tsx
│       components/PlaybackSync.tsx  components/PlaybackLoadingIndicator.tsx
│       components/PlayerArtwork.tsx  components/PlayerBackground.tsx
│       components/PlayerControls.tsx  components/PlayerHeader.tsx
│       components/PlayerQueueDrawer.tsx  components/PlayerQueueFooter.tsx
│       components/PlayerQueueHeader.tsx  components/PlayerQueueItem.tsx  components/PlayerSeek.tsx
│       components/SleepTimerDrawer.tsx  components/SongInfoDrawer.tsx
├── processing/                   # job progress for the player loading indicator (2 files)
│   ├── hooks/useJobProgress.ts   # per-job fake-progress ticker
│   └── utils/progress.ts         # time-based getFakeProgress()
├── profile/                      # account screen (1 file)
│   └── screens/ProfileScreen.tsx
├── search/                       # search + history/recents (31 files)
│   ├── index.ts  types/index.ts  api/itunes.api.ts  api/ytmSearch.api.ts  api/deezerSearch.api.ts
│   ├── store/searchPrefsStore.ts  hooks/useRecentSongs.ts
│   ├── hooks/useSearchHistory.ts  hooks/useSearchQuery.ts  hooks/useYtmSearchEnabled.ts
│   ├── utils/itunesHelpers.ts  utils/activeQuery.ts  utils/artwork.ts  utils/hydration.ts
│   ├── utils/playPayload.ts  utils/searchWithFallback.ts  utils/ytmHelpers.ts  utils/deezerHelpers.ts
│   ├── utils/*.test.ts (activeQuery, artwork, deezerHelpers, hydration, itunesHelpers, playPayload, searchWithFallback, ytmHelpers)
│   ├── screens/SearchScreen.tsx
│   └── components/AlbumListCard.tsx  components/ArtistListCard.tsx  components/SearchSourceChips.tsx
        components/SearchResultsSkeleton.tsx
├── server/                       # runtime server config + setup/switch UI (39 files)
│   ├── index.ts  api/serverValidation.ts  api/serverValidation.test.ts
│   ├── api/setupApi.ts  api/setupApi.test.ts  # setup token/config/poll
│   ├── components/SecretInput.tsx  components/SetupTokenStep.tsx
│   ├── components/SetupStorageStep.tsx  components/SetupPlaybackStep.tsx
│   ├── components/SetupApiKeysStep.tsx  components/SetupFinishStep.tsx
│   ├── components/SetupField.tsx  # shared wizard field idioms
│   ├── hooks/useServerSetup.ts  hooks/useServerSwitch.ts  hooks/useSetupWizard.ts
│   ├── screens/ServerSetupScreen.tsx  screens/ServerManagementScreen.tsx
│   ├── screens/SetupWizardScreen.tsx  store/serverStore.ts
│   ├── utils/serverConfig.ts  utils/serverConfig.test.ts  utils/serverStorage.ts
│   ├── utils/serverSwitch.ts  # shared performServerSwitch()
│   ├── utils/setupNavigation.ts  utils/setupNavigation.test.ts  # guard decisions
│   └── utils/sessionGeneration.ts  # refresh invalidation counter
├── settings/                     # Settings hub (5 files)
│   ├── index.ts  components/SettingsRow.tsx  components/SettingsSection.tsx
│   ├── components/CacheSizePicker.tsx  screens/SettingsScreen.tsx
└── song/                         # deep links + sharing (4 files)
    ├── screens/SongDeepLinkRouteScreen.tsx  utils/shareSong.ts
    └── utils/shareLink.ts (+ .test.ts)  # external-id link builders + picker
```

## 5. Feature boundaries and responsibilities

| Feature | Owns | Must NOT own |
|---------|------|--------------|
| `Toast` | Toast UI + imperative singleton | Business logic; feature-specific copy lives at call sites |
| `about` | Developer/about content | App settings |
| `app-validations` | Version/maintenance/OTA gating, remote config fetch | Backend music data |
| `artist` | Artist detail page (iTunes Lookup catalog + Deezer enrichment + hero/sections UI) | Playback engine (calls `usePlayer`), collection detail rendering (pushes `collections` with `from=artist`), search state |
| `artwork-colors` | Palette extraction + cache | Any playback or queue state |
| `auth` | Login/signup/logout/session, token storage + refresh, user object | Playback, navigation decisions (guard lives in `app/`) |
| `collections` | Unified collection detail (remote album OR local playlist) | Playlist mutation (owned by `library`) |
| `drawer` | Global bottom-sheet host + store | Drawer content (owned by callers) |
| `history` | Listening-history queries + screen | Progress reporting (owned by `playback`) |
| `home` | Feed charts + continue-listening + personalised sections/mix cards | Playback engine (calls `usePlayer`); mix detail rendering (owned by `collections`) |
| `library` | Playlist CRUD + playlist screens + playlist share links (build/parse/intent map) + shared-preview screen | Collection detail rendering (owned by `collections`) |
| `lyrics` | Lyrics fetch + view state + synced follow/seek + plain display | Playback engine (seeks via `usePlayer`), player layout (PlayerScreen composes) |
| `miniplayer` | Persistent mini-player UI | Playback state (reads `playback` store) |
| `playback` | Player setup, queue, jobs, smart radio, sync, player screens | Playlist persistence, search |
| `processing` | Job-center UI over `playback` job store | Job creation/polling (owned by `playback`) |
| `profile` | Account display + logout entry | Auth mechanics (owned by `auth`) |
| `search` | iTunes search, search history/recents | Playback (calls `usePlayer`) |
| `settings` | Settings hub list UI only (`SettingsScreen` + `SettingsRow`); links out to owning features | Account UI (owned by `profile`), server UI/logic (owned by `server`) |
| `server` | Runtime server URL: normalize/validate, AsyncStorage persistence, connection validation, setup screen + gate state, Server Management screen + switch orchestration (`performServerSwitch` + session generation, incl. the atomic session reset) | Auth session mechanics, playback engine internals (both called, not owned) |
| `song` | Song deep-link resolution + song share-link building | Player UI; playlist links (owned by `library`), shared link host (in `src/lib/`) |

Known boundary crossings (do not widen without an ADR): `library` invalidates `collections` query keys;
`collections` reads/mixes the `home` `['home', section]` queries for personalised mixes;
`processing` reads `playback` job store; `playback/smartQueue` imports `search` utils; `collections` calls
`libraryApi`; `artist` imports `search` utils/types (iTunes mapping, artwork URLs, play payloads) and pushes
`collections` with `from=artist`; `miniplayer` opens `library` drawers; `apiClient` imports the Toast singleton;
`playback`↔`lyrics`: PlayerScreen composes the lyrics view, corrections invalidate `lyricsKeys` via the
exported key factory, and the synced list seeks via `usePlayer`; tab lists import the `miniplayer`
layout constants (import-free leaf).

## 6. Shared module locations

| Shared need | Location | Rule |
|-------------|----------|------|
| Network client | `src/api/apiClient.ts` | Only Axios instance; feature APIs wrap it, never create their own backend client (sole exception: the `server` validator's unauthenticated bootstrap `fetch`, which must run pre-config) |
| UI primitives | `src/components/ui/` | shadcn-style; new primitives go here, not in features |
| Shared interactive UI | `src/components/*.tsx` | Only when used by ≥2 features |
| Theme/tokens | `src/lib/theme.ts` | `NAV_THEME`; NativeWind classes reference `tailwind.config.js` tokens |
| Class merging | `src/lib/utils.ts` | `cn()`; use everywhere instead of manual joins |
| Share-link host | `src/lib/shareLinkBase.ts` | `SHARE_LINK_BASE`; neutral home (song + playlist links build on it, neither feature owns it) |
| Link-only share payload | `src/lib/shareLink.ts` | `shareLinkOnly()`; Android `message` + title, iOS `url` + title (never both); title is the item's name |
| Deep-link target | `src/lib/deepLinkTarget.ts` | Pending `/p/<id>` + `/song/<id>` target: `+native-intent` records, AuthGuard consumes; neutral home so neither route nor guard layer owns it; a malformed preview-only song `it` param is dropped at capture (valid `it` is ignored by the resolver) |
| Global styles | `src/global.css` | NativeWind entry; keep minimal |
| Toast access | `src/features/Toast/` | `useToast()` in React, `toastImperative` outside React |
| Bottom sheet | `src/features/drawer/` | `useBottomSheet().open(node, snapPoints)` |
| Route alias | `@/*` → `src/*` | `tsconfig.json`; use for cross-feature imports |

## 7. Baseline size stats (generated, `wc -l`)

| Area | Files | Lines |
|------|------:|------:|
| `src/api` | 3 | 732 |
| `src/app` | 29 | 1,255 |
| `src/components` | 24 | 2,671 |
| `src/features/Toast` | 3 | 318 |
| `src/features/about` | 2 | 142 |
| `src/features/app-validations` | 7 | 1,062 |
| `src/features/artist` | 14 | 1,923 |
| `src/features/artwork-colors` | 3 | 243 |
| `src/features/auth` | 21 | 2,061 |
| `src/features/collections` | 15 | 2,604 |
| `src/features/drawer` | 5 | 321 |
| `src/features/history` | 5 | 507 |
| `src/features/home` | 17 | 1,915 |
| `src/features/library` | 30 | 2,792 |
| `src/features/lyrics` | 20 | 1,513 |
| `src/features/miniplayer` | 3 | 713 |
| `src/features/playback` | 92 | 18,649 |
| `src/features/processing` | 2 | 55 |
| `src/features/profile` | 1 | 114 |
| `src/features/search` | 33 | 2,616 |
| `src/features/server` | 40 | 13,340 |
| `src/features/settings` | 5 | 487 |
| `src/features/song` | 4 | 619 |
| `src/lib` | 9 | 703 |
| `src/global.css` | 1 | 59 |
| **Total** | **388** | **57,414** |

Largest files (watch for growth): `server/utils/setupNavigation.test.ts` (1,472),
`playback/services/playlistPendingService.test.ts` (1,372),
`playback/utils/playOrder.test.ts` (1,155),
`playback/services/listQueueService.ts` (913), `server/api/adminSongsApi.test.ts` (806),
`playback/services/smartQueueService.ts` (795), `server/api/adminStorageApi.test.ts` (773),
`server/api/setupApi.test.ts` (767), `server/api/setupApi.ts` (702),
`playback/utils/playOrder.ts` (654).

## 8. Reference maintenance

- This file is updated only when an approved structural change lands (new/renamed/moved directories or files,
  new routes, new stores, new entry points).
- After such a change: regenerate the tree (`find`, excluding `node_modules/.git/.expo`), refresh §7 stats,
  refresh `docs/FILE_INVENTORY.md`, and record the new baseline commit hash at the top.
- Content-only edits (no structural change) do not require touching this file, but line-count drift beyond
  ~20% in any file should prompt a baseline refresh so the reference stays useful.


