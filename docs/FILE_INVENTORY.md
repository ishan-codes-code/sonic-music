# Sonic Music — Source File Inventory (Baseline)

> Baseline commit `2486b5c` (`2486b5cfc679f2984251c9ac60e9a10163864b02`, 2026-12-12) — the parent of
> the commit that re-baselined. Counts generated with `wc -l` on that tree.
> Total: **322 files, 43,049 lines** under `src/`.
> Structural delta (uncommitted, 2026-11-21): +`src/features/server/` (7 files, 598 lines);
> `apiClient.ts` 205→225, `_layout.tsx` 281→320, `playerSetup.ts` 61→66.
> Structural delta (uncommitted, 2026-11-22, Settings hub + Server Management):
> +`src/features/settings/` (3 files, 155 lines), +`src/app/(tabs)/settings/` (3 files, 15 lines)
> replacing `src/app/(tabs)/profile/index.tsx`, +`ServerManagementScreen` (241) +
> `useServerSwitch` (174) in `src/features/server/`, +playback reset primitives (+106).
> Structural delta (uncommitted, 2026-11-22, Login → Server Setup review):
> +`src/app/(auth)/server-setup.tsx` (5) +`utils/serverSwitch.ts` (67, extracted from
> `useServerSwitch` 174→138); also records earlier race-fix drift (+32 playback).
> Structural delta (uncommitted, 2026-11-22, contextual setup CTA):
> `useServerSetup` 89→105 + `ServerSetupScreen` 171→180 (Login/Continue label).
> Structural delta (uncommitted, 2026-11-22, setup CTA + keyboard polish):
> no back button, Continue + green check when untouched, focus scrolls input up.
> `useServerSetup` 105→103, `ServerSetupScreen` 180→176.
> Structural delta (uncommitted, 2026-11-22, Android keyboard-aware scroll):
> +`useKeyboardAwareScroll.ts` (65, shared auth + server); Login 141→146,
> Signup 149→155, ServerSetupScreen 176→170 (blind scrollToEnd removed).
> Structural delta (uncommitted, 2026-11-22, keyboard-scroll geometry fix):
> safe-area-top compensation in the hook (65→79).
> Structural delta (uncommitted, 2026-11-22, dynamic keyboard bottom padding):
> hook tracks keyboard height + exposes padding (79→126), scroll sequenced via
> onContentSizeChange; Login 146→155, Signup 155→164, Setup 170→176.
> Structural delta (uncommitted, 2026-11-22, PR #10 review races):
> +`utils/sessionGeneration.ts` (23); `apiClient` 225→260 + `tokenManager`
> 121→144 (session-generation refresh guards); `pollingResolver` 208→231 +
> `playbackApi` 42→56 + `jobResolver` 13→16 (pre-request generation capture);
> `serverStore` 97→122 (first-time stale-token clear, storage-failure safe
> load); `serverStorage` 47→45 (reads throw on failure); `serverValidation`
> 97→112 (NestJS-shape identity check); `useServerSetup` 103→124 (attempt
> guards); hook 126→137 (focus re-sync); `serverSwitch` 67→71, `index` 35→39.
> Working tree: **201 files, 17,714 lines** (committed as f7166a0 without re-baseline).
> Structural delta (uncommitted, PR #10 follow-up: token-refresh race close):
> generation-tagged refresh queue + ownership (`apiClient` 260→327),
> `tokenManager` 144→161 (takeover + guarded finally), `sessionGeneration`
> 23→53 (invalidation listeners), `index` 39→40.
> Working tree: **201 files, 17,829 lines**.
> Structural delta (uncommitted, PR #10 audit fixes: storage race close):
> serialized + stamped token storage (`tokenStorage` 32→95); captured-URL +
> `saveTokensIfCurrent` refreshes (`apiClient` 327→349, `tokenManager`
> 161→186); radio guards (`smartQueueService` 444→491); `playPlaylist`
> cancellation return (`usePlayer` 562→566).
> Working tree: **201 files, 17,990 lines**. Re-baseline on commit.
> Structural delta (uncommitted, foreground playback resync):
> +`services/nativeSync.ts` (142, shared native→store resync); `PlaybackSync`
> 318→316 (extracted metadata/status mapping, AppState foreground resync);
> `trackPlayerService` 84→90 (headless resync call).
> Working tree: **202 files, 18,136 lines**. Re-baseline on commit.
> Structural delta (uncommitted, resync optimistic-song guard):
> `nativeSync` 142→149 (skip track sync while a stream request is pending).
> Working tree: **202 files, 18,143 lines**. Re-baseline on commit.
> Structural delta (uncommitted, resync error-priority fix):
> `nativeSync` 149→152 (native errors applied before the pending-job guard).
> Working tree: **202 files, 18,146 lines**. Re-baseline on commit.
> Structural delta (uncommitted, headless full-metadata fix):
> `trackPlayerService` 90→91 (transition applies `syncTrackMetadata` directly).
> Working tree: **202 files, 18,147 lines**. Re-baseline on commit.
> Structural delta (uncommitted, server wizard finalize):
> `/health` validation (`serverValidation` 112→147), bounded remote-config
> fetch (`versionService` 164→187, 10s timeout), first-connect success toast
> (`useServerSetup` 124→133), "Configured" management label (copy-only),
> +`serverConfig.test` (177) +`serverValidation.test` (251)
> +`versionService.test` (224, `node:test` via tsc + node runner, no runner dep).
> Working tree: **205 files, 19,098 lines**. Re-baseline on commit.
> Structural delta (uncommitted, backend setup wizard):
> authoritative `/health` identity + `setupRequired` routing
> (`serverValidation` 147→200), +`setupApi` (514) +`setupApi.test` (484) +
> `useSetupWizard` (371) +`components/` (5 files, 643) +`SetupWizardScreen`
> (142) +`(auth)/setup-wizard` route (5); `useServerSetup` 133→143 (wizard
> routing), `useServerSwitch` 138→148 (setup-target block), `index` 40→71,
> `serverValidation.test` 251→327.
> Working tree: **215 files, 21,438 lines**. Re-baseline on commit.
> Structural delta (uncommitted, setup navigation race fix):
> guards keep the root Stack mounted (overlay loaders, routed setup) +
> commit-driven wizard routing (`serverStore` 122→159: `setupPending` +
> `setupRequestId`, atomic `setServer`), +`setupNavigation` (296, pure guard
> decisions shared by `_layout` + `useServerSetup` + tests)
> +`setupNavigation.test` (933, 33 node:test regressions); `_layout` 320→382
> (always-mounted Stack, `checkAuth` gated on configured server),
> `index.tsx` 9→10 (renders null, guards own boot routing),
> `useServerSetup` 143→161 (commit-driven, review-mode fix),
> `useSetupWizard` 371→375 (clear pending on completion),
> `serverSwitch` 71→75 (setup-flag plumb-through), `index` 71→94.
> Working tree: **217 files, 22,816 lines**. Re-baseline on commit.
> Structural delta (uncommitted, setup wizard 5-step + boot discovery):
> -`components/SetupDatabaseStep.tsx` (124),
> `SetupInitializeStep.tsx`→`SetupFinishStep.tsx` (112),
> +`SetupPlaybackStep` (123) +`SetupApiKeysStep` (113) +`SetupField` (96,
> shared step fields); `useSetupWizard` 375→427 (one-shot save,
> session-validating completion), `setupApi` 514→579 (storage/playback/key
> registries, required-field + worker-URL validation), `serverValidation`
> 200→210 (setupRequired+unconfigured Termux branch), `setupNavigation`
> 296→330 (review-aware follow-ups, no unchanged shortcut), `useServerSetup`
> 161→156 (always re-validates), `serverStore` 159→175
> (`markSetupPending`), `_layout` 382→462 (background boot /health
> discovery); suites 19/27/36/19 green.
> Working tree: **219 files, 23,365 lines**. Re-baseline on commit.
> Structural delta (uncommitted, wizard abandon + single session check):
> wizard `beforeRemove` releases `setupPending` (`useSetupWizard` 427→448),
> idle-only auth init (`setupNavigation` 330→360, `setupNavigation.test`
> 1017→1227 with 43 regressions, `_layout` 462→471, barrel 101→103); theme
> muted placeholders (`SecretInput` 90→91, `SetupField` 96→97,
> `ServerSetupScreen` 176→177, `ServerManagementScreen` 241→242); suites
> 19/27/43/19 green.
> Working tree: **219 files, 23,641 lines**. Re-baseline on commit.
> Structural delta (feat/local-storage, Local storage mode): health/setup
> advertise + parse `storageModes` (`serverValidation` 210→244,
> `serverValidation.test` 338→409 with 22 tests, `setupApi` 579→703,
> `setupApi.test` 546→774 with 39 tests, `setupNavigation.test` 1227→1229);
> wizard mode selector + local path (`useSetupWizard` 448→572,
> `SetupStorageStep` 139→279, `SetupWizardScreen` 148→166, barrel 103→109);
> pending playlist tracks (`usePlayer` 694→948, +`playback/services/
> playlistPendingService.ts` 234, +`playback/utils/streamHelpers.ts` 124 +
> `streamHelpers.test.ts` 196 with 11 tests, `pollingResolver` 231→239 with
> owner abort, `jobResolver` 16→17, `playbackHelpers` 45→47 with
> `getPlaybackUrl()` removed, `playback/types` 177→188, `serverSwitch`
> 75→77, `useCollection` 110→115, `CollectionScreen` 483→498,
> `library/types` 48→53, services barrel 17→34); suites 22/39/43/11 green.
> Working tree: **223 files, 25,476 lines**. Re-baseline on commit.
> Structural delta (feat/local-storage, pending-insertion race fix): entry
> pipelines with per-entry ownership (`playlistPendingService` 234→351,
> `playlistPendingService.test` 406 with 8 tests, `usePlayer` 948→987 with
> production deps + joinable publishes, services barrel 34→38),
> +`playback/services/jobCancellation.ts` (21, shared cancel signal),
> `pollingResolver` 239→235 (re-export).
> Working tree: **225 files, 26,059 lines**. Re-baseline on commit.
> Structural delta (feat/local-storage, sequential queue + 429 + cleartext):
> sequential background resolution + serialized inserts
> (`playlistPendingService` 351→409, `playlistPendingService.test` 406→577
> with 12 tests, `usePlayer` 987→989, barrel 38→39), HTTP 429 wait
> (`pollingResolver` 235→285, +`playback/services/rateLimit.ts` 92 +
> `rateLimit.test.ts` 184 with 9 tests), Termux warning
> (`SetupStorageStep` 279→293); +expo-build-properties 1.0.10 with
> android.usesCleartextTraffic.
> Working tree: **227 files, 26,631 lines**. Re-baseline on commit.
> Structural delta (feat/admin-storage, admin storage settings):
> +`server/api/adminStorageApi.ts` (593) +`server/api/adminStorageApi.test.ts`
> (776, 44 tests) +`server/hooks/useAdminStorage.ts` (605)
> +`server/screens/AdminStorageScreen.tsx` (384)
> +`server/utils/adminStorageReset.ts` (47) +`auth/utils/refreshError.ts` (46)
> +`(tabs)/settings/storage.tsx` (19); `SetupStorageStep` 293→306 /
> `SetupPlaybackStep` 123→141 (optional admin props, wizard defaults
> unchanged), `SettingsScreen` 66→77, `index` 109→145, `apiClient` 349→358
> (network refresh preserves session), `auth.types` 23→28, `_layout` 156→157;
> suites 44/39/22/43/19/9/11/12/9 green, `tsc --noEmit` clean.
> Working tree: **234 files, 29,194 lines**. Re-baseline on commit.
> Structural delta (feat/admin-storage, root-stack admin route): admin
> storage off the mounted tab navigator (`(tabs)/settings/storage.tsx` →
> `src/app/admin-storage.tsx` 23, same guard) so visits mount fresh; +root
> `Stack.Screen` (`_layout` 471→478, `gestureEnabled: false`), Settings row
> pushes `/admin-storage`, `(tabs)/_layout` 157→156, `AdminStorageScreen`
> 384→389 (mini-player end clearance). Working tree:
> **234 files, 29,209 lines**. Re-baseline on commit.
> Structural delta (feat/admin-songs, admin songs management):
> +`server/api/adminSongsApi.ts` (643) +`server/api/adminSongsApi.test.ts`
> (809, 37 tests) +`server/hooks/useAdminSongs.ts` (263)
> +`server/screens/AdminSongsScreen.tsx` (385) +`app/admin-songs.tsx` (23);
> `_layout` 478→480, `SettingsScreen` 77→86, `index` 145→177. Working tree:
> **239 files, 31,375 lines**. Re-baseline on commit.
> Structural delta (feat/admin-songs, shared SectionTabs): tab switcher moved
> `processing/components/SectionTabs.tsx` (67) → `src/components/SectionTabs.tsx`
> (93, generic keys + optional counts + spacing override, conditional shadow-sm
> removed — it crashed tab switches via a css-interop dev warning that throws on
> navigation context getters); adopted by Downloads (import only) and Manage Songs
> (`AdminSongsScreen` 385→360, hand-built tabs deleted). Working tree:
> **239 files, 31,376 lines**. Re-baseline on commit.
> Structural delta (feat/admin-users, admin users management): login 401s skip
> refresh (contactEmail handling removed); signup gains an optional setup token
> (single server-message toast) + a post-setup "Create admin account" route fed
> by a memory-only token; Users screen (Pending/Members, approve/reject/role
> actions, refetch-every-action, 403 state) + Settings row with pending badge +
> quiet focus role refresh. +`api/requestPolicy.ts` (52)
> +`api/requestPolicy.test.ts` (114, 8 tests) +`(auth)/create-admin.tsx` (41)
> +`app/admin-users.tsx` (23) +`auth/utils/pendingAdminToken.ts` (48)
> +`auth/utils/pendingAdminToken.test.ts` (77, 5 tests)
> +`auth/utils/validation.test.ts` (73, 5 tests)
> +`server/api/adminUsersApi.ts` (403)
> +`server/api/adminUsersApi.test.ts` (431, 21 tests)
> +`server/hooks/useAdminUsers.ts` (275)
> +`server/screens/AdminUsersScreen.tsx` (377); `apiClient` 358→373, `_layout`
> 480→482, `(auth)/_layout` 12→13, `auth.types` 28→33, `useAuth` 39→42,
> `useSignup` 62→125, `auth/index` 15→31, `SignupScreen` 164→210, `authStore`
> 134→154, `validation` 16→59, `useSetupWizard` 572→581, `server/index`
> 177→208, `serverStore` 175→181, `setupNavigation` 360→379,
> `setupNavigation.test` 1229→1290 (+2 tests), `SettingsRow` 83→93,
> `SettingsScreen` 86→143. Working tree: **250 files, 33,697 lines**.
> Re-baseline on commit.
> Structural delta (fix/history-token, long-lived history token for progress sync):
> +`auth/utils/historyToken.ts` (182, fetch-if-needed + header push/restore/clear)
> +`auth/utils/historyTokenPolicy.ts` (110, pure 7-day refresh/usability/selection/session
> predicates) +`auth/utils/historyTokenPolicy.test.ts` (234, 21 tests);
> `apiClient` 373→368 + `tokenManager` 186→180 (refreshed-access header pushes
> removed); `useProgressSyncAuth` 50→61 (mount + foreground history sync, dead
> cleanup removed); `tokenStorage` 95→121 (history key + stamped save, rides in
> clear); `authStore` 154→167 (direct header clear on session ends); `auth.api`
> 21→37 + `auth.types` 33→37 (`historyToken` endpoint); `requestPolicy` 52→62 +
> `requestPolicy.test` 114→139 (+2 tests: history-token toast silence + refresh
> entry); `playerSetup` 116→114 (restore helper). Working tree:
> **253 files, 34,326 lines**. Re-baseline on commit.
> Structural delta (fix/radio-anchor, tapped-song radio anchor): every song
> tap restarts radio anchored on the tapped song (`usePlayer` 1114→1153:
> insert-after-active under the queue lock + tail trim + cancel/reset/start
> with seed; `smartQueueService` 752→822: session anchor on every fetch +
> shared trim with after-active duplicates + song-tap entry;
> `recommendationApi` 72→74 via +`playback/api/recommendParams.ts` (29, pure
> query builder) +`recommendParams.test.ts` (62, 3 tests); `streamHelpers`
> 124→190 + `streamHelpers.test` 196→311 with 20 tests (tap targets + tail
> collection); services barrel 39→40). Unanchored `/recommend` callers
> unchanged. Suites 330 green (318 + 12 new), `tsc --noEmit` clean, lint
> findings identical to base (26E/102W). Working tree:
> **255 files, 35,224 lines**. Re-baseline on commit.
> Structural delta (fix/radio-anchor, kill-before-trim + resume retry):
> `usePlayer` 1153→1173 (fresh-tap kill-block: cancel/reset/trim in one
> lock with an inside recheck, single anchored start after; resume path
> retries via `ensureSmartQueueActive`). Suites 330 green, `tsc --noEmit`
> clean, lint findings identical to base (26E/102W). Working tree:
> **255 files, 35,244 lines**. Re-baseline on commit.
> Structural delta (fix/radio-anchor, stale-load guards + trim cleanup):
> `usePlayer` 1173→1180 (stale `loadTrack` runs change nothing incl.
> `play()`; map publish moved inside the load for retry republish; append
> via `insertMediaItem`), `smartQueueService` 822→805 (trim map cleanup by
> live-queue membership, fire-and-forget window top-up, 7-ahead /
> 9-lookahead); audit ≥5→≥7. Suites 330 green, `tsc --noEmit` clean, lint
> findings identical to base (26E/102W). Working tree:
> **255 files, 35,234 lines**. Re-baseline on commit.
> Structural delta (feat/radio-quality, radio window + lazy lookup + drawer):
> radio asks for 50 (`smartQueueService` 805→853: limit 20→50, lazy iTunes
> enrich inside processBatch under the 9-lookahead cap with first-load /
> append / reseed kicks, trim finally notifies even when committing
> nothing); dead `recordListeningEvent` removed (`playback.api` 25→14);
> queue drawer is one list (`PlayerQueueDrawer` 293→326: Now playing /
> Next in queue / Next from radio vs plain Up next, shuffle keeps
> Shuffling-from, song-identity tap/remove via live lookup,
> mediaId+occurrence keys, SleepTimerDrawer Timer with active state,
> empty "Nothing up next"); `PlayerQueueHeader` 40→24 (now-playing only) +
> `PlayerQueueFooter` 32→16 (quiet "Adding more songs…" via radio / <7 /
> non-failed); -`SmartQueueItem.tsx` (83) -`SmartQueueEmpty.tsx` (30) +
> `utils/queueDrawerHelpers.ts` (112, pure lookup/keys/footer) +
> `queueDrawerHelpers.test.ts` (205, 14 node:test); `useSmartQueueStore`
> 140→133 (viewMode removed, cancel/consumed untouched). Suites 344 green
> (330 + 14 new), `tsc --noEmit` clean, lint 24E/102W (base 26E/102W, -2
> dead display-name errors). Working tree:
> **255 files, 35,469 lines**. Re-baseline on commit.
> Structural delta (perf/search-open-and-drawer + perf/scroll-drawer-polish,
> search prefs store): +`search/store/searchPrefsStore.ts` (135, zustand
> recents + YTM-toggle cache: once-per-slice AsyncStorage hydration,
> user-write-wins, failed-read retry) +`search/utils/hydration.ts` (51, pure
> ordering transitions) +`search/utils/hydration.test.ts` (113, 9 tests);
> `useRecentSongs` 68→25 + `useYtmSearchEnabled` 41→20 (thin store
> selectors, persistence owned by the store); +`search/utils/activeQuery.ts`
> (10, live-input gate for the debounced query) +`activeQuery.test.ts` (32,
> 3 tests) +`search/utils/artwork.ts` (27, list-size artwork URLs) +
> `artwork.test.ts` (63, 6 tests). Search section reconciled (28 files,
> 1,976 lines, incl. previously unrecorded YTM slice files). Suites 389
> green, `tsc --noEmit` clean. Working tree:
> **272 files, 36,738 lines**. Re-baseline on commit.
> Structural delta (perf/navigation-feel, tab transitions): +`lib/tabTransitions.ts`
> (67) +`lib/tabTransitions.test.ts` (85, 11 tests); `(tabs)/_layout` uses the
> standard tabPress + navigate bar with custom scene interpolators;
> `lib` section reconciled (4 files + global.css). Suites 400 green,
> `tsc --noEmit` clean. Working tree:
> **274 files, 36,986 lines**. Re-baseline on commit.
> Structural delta (feat/search-redesign, search pages redesign):
> +`search/components/SearchSourceChips.tsx` (69, memoized source chips over
> the YTM-toggle selector) +`search/components/SearchResultsSkeleton.tsx`
> (55, static 8-row loading skeleton) +`search/utils/rowDuration.ts` (27,
> `formatRowDuration()`) +`rowDuration.test.ts` (78, 11 tests);
> `SearchFocusScreen` 262→256 (chips replace the Switch row, 44px back+input
> header, skeleton replaces the spinner, results rows show duration),
> `SearchScreen` 53→52 (dead Camera icon removed, Pressable fake bar),
> `RemoteSongListCard` 348→365 (optional `showDuration`; the recorded 375
> was stale). Search section reconciled (32 files, 2,198 lines). Suites
> 411 green, `tsc --noEmit` clean. Working tree:
> **278 files, 37,225 lines**. Re-baseline on commit.
> Structural delta (feat/search-redesign, row-duration revert):
> -`search/utils/rowDuration.ts` (27) -`rowDuration.test.ts` (78, 11 tests);
> `RemoteSongListCard` 365→348 (`showDuration` removed, pre-redesign bytes);
> `SearchFocusScreen` 256→255. Search section reconciled (30 files, 2,092
> lines). Suites 400 green, `tsc --noEmit` clean. Working tree:
> **276 files, 37,102 lines**. Re-baseline on commit.
> Structural delta (feat/search-redesign, chips fix): `SearchSourceChips`
> 69→52 (colors + layout via className like every other button in the app
> — amber-400/black selected, #282828/grey unselected — after the
> StyleSheet-delivered chip background did not render; opacity-only press
> feedback); chips render only while a query is typed (hidden over
> recents). Search section reconciled (30 files, 2,075 lines). Suites 400
> green, `tsc --noEmit` clean. Working tree:
> **276 files, 37,085 lines**. Re-baseline on commit.
> Structural delta (feat/search-redesign, history-row look): `HistorySongCard`
> 276→288 (row mirrors the song-row design: 48px artwork with ml-4/mr-3,
> list-size URL + recyclingKey, same title/subtitle sizes, ghost icon
> buttons with EllipsisVertical; playedAt line, remove flow and dialog
> untouched). History section reconciled (5 files, 507 lines). Suites 400
> green, `tsc --noEmit` clean. Working tree:
> **276 files, 37,104 lines**. Re-baseline on commit.
> Structural delta (feat/player-overhaul, player smoothness + song correction):
> queue drawer renders one-pass `UpcomingRowModel`s (stable keys/handlers,
> no-op refetch skip; `PlayerQueueDrawer` →310, `PlayerQueueItem` →240 with
> render-field comparator, `PlayerQueueHeader` →42); miniplayer progress owns
> its own subscription (→216); `+playback/utils/correctionResult.ts` (60) +
> test (88, 9 tests), `+extractYoutubeId.ts` (84) + test (94, 38 tests),
> `+correctionCaches.ts` (28) + test (32, 1 test),
> `+services/songCorrectionService.ts` (136, background fix worker),
> `+components/FixSongDrawer.tsx` (182); `SongInfoDrawer` →135 (source/fix
> rows); `playback.api` →20 (`POST /song/:id/correct`), `playbackApi` →86
> (`correctSong`), types →212. Playback section reconciled (60 files, 9,140
> lines, incl. previously unrecorded/stale rows). Suites 458 green,
> `tsc --noEmit` clean. Working tree:
> **284 files, 38,224 lines**. Re-baseline on commit.
> Structural delta (feat/player-overhaul, slim info drawer): `SongInfoDrawer`
> 135→127 (detail rows removed; compact 80px horizontal header with album
> subtitle; actions render directly, no ScrollView; link failure toasts);
> `PlayerScreen` 148→150 (info drawer opens with dynamic sizing, no snaps).
> Playback section reconciled (60 files, 9,134 lines). Suites 458 green,
> `tsc --noEmit` clean. Working tree:
> **284 files, 38,218 lines**. Re-baseline on commit.
> Structural delta (feat/player-overhaul, drawer back + menu rows):
> `FixSongDrawer` 182→202 (back button swapping to the info drawer);
> `SongInfoDrawer` 127→122 (actions reorganized to icon + title + chevron
> menu rows). Playback section reconciled (60 files, 9,149 lines). Suites
> 458 green, `tsc --noEmit` clean. Working tree:
> **284 files, 38,233 lines**. Re-baseline on commit.
> Structural delta (feat/player-overhaul, player UX polish):
> +`components/MarqueeText.tsx` (186, overflow-only marquee);
> +`playback/utils/skipAvailability.ts` (47) + test (117, 8 tests) +
> `hooks/useSkipNextState.ts` (47, live next availability);
> `PlayerControls` 185→267 (marquee meta, play crossfade, next state,
> spring buttons, repeat pop), `PlayerArtwork` 38→74 (pause scale),
> `PlayerHeader` 32→59 (spring buttons + labels). Components reconciled
> (21 files, 2,537 lines); playback reconciled (63 files, 9,505 lines).
> Suites 466 green, `tsc --noEmit` clean. Working tree:
> **288 files, 38,775 lines**. Re-baseline on commit.
> Structural delta (feat/player-overhaul, calm player motion): artwork
> pause/resume on eased withTiming (no springs); repeat pop → 180ms fade;
> play/pause crossfade 150ms; all 8 player pressables opt into the existing
> `timing` feedback (80ms in / 160ms out). `PlayerControls` 267→273,
> `PlayerArtwork` 74→80, `PlayerHeader` 59→61. Playback reconciled (63
> files, 9,519 lines). Suites 466 green, `tsc --noEmit` clean. Working
> tree: **288 files, 38,789 lines**. Re-baseline on commit.
> Structural delta (feat/miniplayer-gestures, miniplayer swipe + marquee):
> +`miniplayer/hooks/useMiniplayerSwipe.ts` (378, horizontal pan: text-only
> follow with fade, 25%-of-card/velocity commit, 40% hold + opposite-side
> slide-in on track change, 900ms ease-back fallback, reduce-motion
> opacity crossfade (ReduceMotion.Never), explicit rest style, rubber-band
> when unavailable, commit haptic);
> +`playback/hooks/useSkipPreviousState.ts` (47, live previous availability,
> recomputes on the published active index); `useSkipNextState` 50→53
> (same index subscription); `skipAvailability` 47→74
> (`getSkipPreviousState`: real previous item, queue-repeat wrap needs a
> tail) + test 114→178 (8→14 tests); `MarqueeText` 207→214 (optional
> `paused`, same pause semantics as paused playback); `MiniplayerScreen`
> 216→317 (pan area over fixed expo-image artwork + stationary clip
> wrapper around the sliding text, display title + Inter artist, UI-thread
> background color ease, controls untouched); `usePlayer` 1192→1223
> (`skipToPreviousItem`: setup-first explicit-index previous, no restart,
> no autoplay); store +`activeIndex` + setter (210→217), types +field
> (212→216), `PlaybackSync` publishes the transition index (322→326),
> `nativeSync` resync publishes the live index (275→287). Suites 485
> green (17 cancelled: network-dependent config/version suites, same 17 on
> the base commit), `tsc --noEmit` clean. Working tree:
> **297 files, 40,164 lines**. Re-baseline on commit.
> Structural delta (feat/immersive-player, Phase B: palette-driven player):
> +`playback/utils/playerGradient.ts` (320, tonal wash from base in HSL
> with post-overlay 4.5:1 clamp net (never fires on wash outputs),
> overlay-alpha interpolation, blur-inclusive 3:1 accent guard with
> lighten recovery, crossfade blend; glow helpers + `compositeBuiltStop`
> removed) + test (450, 42: post-overlay sweep over 19 bases, no-fire +
> no-olive pins, bottom never black, richness, overlay math, worst-case
> + recovery tint outcomes); +`utils/songArtworkUri.ts` (20, one
> artwork-URL rule for the color cache key); +`hooks/useColorPrewarm.ts`
> (101, idle neighbor warm with own queue read + snapshot write-through,
> store-index reconcile); +`components/BlurredBackdrop.tsx` (72, 32px
> blurred artwork at 0.75 opacity, self-crossfading swap, kill switch,
> onError unmount, instant under reduce motion);
> `utils/queueSnapshotCache` 45→70 + test 68→100 (warm-index resolve +
> neighbor helpers, 6 tests); `PlayerBackground` 25→129 (two-layer 600ms
> crossfade with layout-effect ordering, backdrop + readability overlay,
> hook-driven palette); `PlayerArtwork` 91→110 (single neutral shadow
> sharing the pause scale); `PlayerControls` 278→311 + `PlayerSeek`
> 99→100 (accent prop, display title + 70% artist, per-mode repeat
> icons, state dots); `PlayerScreen` 168→172 (accent + bg props);
> `MiniplayerScreen` 317→315 (shared URL rule); `PlaybackSync` 326→330
> (mounts prewarm); `nativeSync` 287→273, store 217→210, types 216→208
> (`trackColors` trio removed: background was the only reader). Suites
> 550 green (0 cancelled), `tsc --noEmit` clean. Working tree: **302
> files, 41,318 lines**. Re-baseline on commit.
> Structural delta (feat/lyrics-view, lyrics view in the full player):
> +`src/features/lyrics/` (16 files, 875 lines: types 16, `lyricsKeys` 8,
> `lyricsApi` 11, `useLyrics` 34, view store 16, `findActiveLineIndex` 28 +
> test 58 with 6 tests, `lyricsTheme` 10 + sweep test 104 with 21 tests,
> `ActiveLineTracker` 40, `LyricsStates` 85, `LyricsToggleButton` 35,
> `LyricsView` 83, `PlainLyrics` 19, `SyncedLyrics` 305, barrel 23);
> inactive lines 0.55→0.85 (sweep-pinned 4.5:1 minimum on the hero worst
> case). `PlayerScreen` 172→195 (Share/Lyrics/Queue footer, artwork↔lyrics
> 250ms crossfade); `PlayerControls` 311→312 (`STATE_DOT_STYLE` export);
> `requestPolicy` 75→87 + test 152→182 (+2 tests); `correctionCaches`
> 28→35 + test 29→30 (lyrics invalidation). Suites 579 green (0
> cancelled), `tsc --noEmit` clean. Working tree: **318 files, 42,267
> lines**. Re-baseline on commit.
> Structural delta (feat/lyrics-view, player/lyrics polish round):
> inactive opacity 0.85→0.59 (26sp bold = AA Large Text 3.0:1; pure sweep
> minimum 0.574, shipped 0.59) + row scale 1.0/0.96; edge fades 19%/20%,
> content padding 72/140 (Plain 16/64), FlatList tuning + measured-offset
> scrolls, 400ms seek-settle guard in the tracker; `PlayerSeek` crisp
> white (accent prop removed; named memo) + edge-aligned geometry
> (slider −14, outer buttons −11, plus −7, title/timestamps at column
> edges); Repeat glyph never swaps (Repeat1 removed, color + dot only);
> `seek()` debug/delay stripped; hero shared-value crossfade replaces
> entering/exiting (no dismiss dark patch; player contentStyle black);
> header height = inset + 56; temp_-id lyrics gate (UUID predicate,
> skeleton until resolved); `stop()` hides lyrics view; state text /80 +
> pulse cancel. Suites 579 green, `tsc --noEmit` clean, lint 20E/100W
> (−1E display-name). Working tree: **318 files, 42,474 lines**.
> Re-baseline on commit.
> Structural delta (feat/lyrics-view, smoothness round): `SyncedLyrics`
> rows/scroll fully UI-thread (activeIndex SharedValue + derived opacity
> 220ms, scale removed; Animated.FlatList + animated scroll handler,
> 480ms glide, initial-settle snap on mount/reopen, drag interrupts on
> frame 0); hero height locked flex-1 (50% cap removed) + hardware
> textures on the artwork layer and `BlurredBackdrop`; `MarqueeText`
> phase loop (hold/scroll timers + withTiming callback) with rest-state
> left-edge-opaque mask via `getMarqueeMaskColors` (+2 tests).
> Suites 581 green, `tsc --noEmit` clean, lint 20E/100W (unchanged).
> Working tree: **318 files, 42,632 lines**. Re-baseline on commit.
> Structural delta (feat/lyrics-view, smoothness fixes round): both
> `SyncedLyrics` scroll branches run via `runOnUI` module worklets
> (snap + 480ms glide with finish-gated programmatic flag); rows observe
> the shared active index directly (no derived value); container height
> is state (settle gated on layout) driving dynamic edge-clear padding
> (0.35H/0.48H, fallbacks 140/200) and list tuning 40/20/15; line height
> 34 + py-2.5; `MarqueeText` pause ease-back settles via `afterPauseEase`
> (cancelled-flag checked); player proportions round (artwork
> min(width−56, 0.42H), 23/29 title, 26px plus, 68px play circle, 28px
> skips, tabular seek timestamps, px-7 footer grid, header tracking).
> Suites 581 green, `tsc --noEmit` clean, lint 20E/100W (unchanged).
> Working tree: **318 files, 42,713 lines**. Re-baseline on commit.
> Structural delta (feat/lyrics-view, final polish round): vivid accent
> (`controlTintFor`: s≥0.65, l≈0.6, grey stays white, 3:1 guard) + tests
> rewritten; state dots deleted (stroke 2.25/1.75 + selected instead);
> lyrics-mode artwork thumbnail + marquee pause + entering-only title
> fade in `PlayerControls` (props from `PlayerScreen`); Android native
> `fadingEdgeLength` (MaskedView iOS-only now), 700ms sheet-ease glide,
> list entering fade; reopen reset (activeIndex −1 on hide, settle
> forgotten — `settleDecision` pure helper + 6 tests); seek-hold
> (`seekHold` helper + 4 tests, thumb/label hold ≤1.5s/1500ms);
> spacing scaled at 640dp (seek 14, transport 14, footer gap 16 —
> full 14/18/20 left 11.2dp slack). Suites 592 green, `tsc` clean,
> lint 20E/100W. Working tree: **322 files, 43,049 lines**.
> Baseline refresh (commit on top of `2486b5c`): header + section totals now
> describe the `2486b5c` tree (322 files, 43,049 lines); playback reconciled
> to 74 files / 11,619 lines in both docs (inventory had 68/10,264,
> ARCHITECTURE §7 had 67/10,155), miniplayer 2/693. This commit also lands:
> mid-bright `#8c8c8c` tint worst case + saturation floor 0.75; inactive
> lyrics opacity 0.42 (sweep minimum 0.40); blur radius 8; tracker held-index
> reconcile (`activeLineNotify` + 5 tests); temp-id failure → empty state;
> `PlainLyrics` keyed per song; row a11y label/hint; fallback scroll respects
> reduce motion; retry cancel/recheck/snap-preserving; `PlayerSeek` hold
> keyed to song + late completions dropped; `seek()` returns boolean.
> Suites 597 green, `tsc` clean. Working tree: **324 files, 43,285 lines**.
> Re-baseline on commit.
> Structural delta (feat/home-feed, from `release/4.0` `7ed8058`): home
> Feed/Recents are now expo-router `Tabs` with `TabHeader` as the top tabBar
> (`lazy`, `freezeOnBlur`, fade-only, back-to-Feed); `GET
> /home/on-repeat|rediscover|artist-mix|because-you-played` hooks
> (`['home', section]`, 10-min stale, focus-stale refetch, logout clear);
> `HomeFeedScreen` section `FlatList` (greeting, Continue listening, Made
> for you, Because you played, Trending Songs, Top Albums; You Might Also
> Like + Trending Now removed); mix cards (`PlaylistArtwork` covers) open
> `CollectionScreen?mix=` read-only through the same home query; cards take
> stable queue handlers (no per-card `usePlayer`), horizontal lists use
> `getItemLayout`/`initialNumToRender={3}`, charts request 25 (verified).
> +`MadeForYouSection` (86) +`MixCard` (83) +`BecauseYouPlayedSection` (87)
> +`homeFeed` (82) +`homeFeed.test` (136); `HistoryScreen` unchanged.
> Suites 605 green, `tsc --noEmit` clean, lint 20E/100W (baseline-red).
> Working tree: **329 files, 44,150 lines**. Re-baseline on commit.
> Structural delta (feat/home-feed, collection/back + persistence round on
> `c908b92`): one `goBack` (`navigate` to `from` tab; deep-link albums/mixes
> Home, playlists Library) shared by header arrow + focus-only `BackHandler`;
> `PlaylistArtwork` on expo-image (memory-disk, recyclingKey); Made-for-you
> fixed same-size slots; `/home/*` responses persisted in AsyncStorage
> (server+user keys, empty removes, logout/server-switch clear);
> `SongListCard` rows take screen queue handlers; collection list
> `initialNumToRender={8}`; Home tabs `freezeOnBlur: false`.
> +`homeSectionStorage` (69). Suites 606 green, `tsc` clean, lint 20E/98W.
> Working tree: **330 files, 44,365 lines**. Re-baseline on commit.
> Structural delta (feat/home-feed, verification round on `93f4447`):
> id-less home items dropped at normalize + restore; restored sections
> stamped `updatedAt: 0` (never over fresher network data); error states
> only with no data (Because-you-played, mix collection); empty mixes take
> no slot; Home header in flow via `tabBarPosition: 'top'` (`pt-12`
> wrappers gone); Recents focus-refetch in its route wrapper; youtubeId
> active-row match. Suites 612 green, `tsc` clean, lint 20E/98W.
> Working tree: **330 files, 44,520 lines**. Re-baseline on commit.
> Structural delta (feat/home-feed, review-findings round on `5190351`):
> error-with-empty-data mixes take no slot (retry kept for errors without
> data); `parseStoredHomeSection` rejects JSON null/non-objects; homeFeed
> test header documents the in-checkout build; Home/Collections section
> totals + drifted rows refreshed to the tree (Home 1,912, Collections
> 1,593). Baseline hash untouched: full re-baseline (hash + whole-tree
> stats) stays due as its own commit.
> Working tree: **330 files, 44,531 lines**. Re-baseline on commit.
> Structural delta (feat/search-simplify, from `release/4.0` `5eeb2a5`):
> Search is one screen (`SearchScreen` 52→262); -`SearchFocusScreen`,
> -`ExploreGenres`, -`GenreScreen`, -`search/[genre]` route, -`genre.api`,
> -`useGenreTracks`, -`genreSongs` invalidation + comment + test;
> `LASTFM_API_KEY` removed from the setup wizard (YouTube field takes
> `go`+submit, API-key copy singular). Deleted rows dropped; app/search/
> server/playback section totals + touched rows refreshed to the tree.
> Working tree: **324 files, 43,958 lines**. Re-baseline on commit.
> Structural delta (feat/search-simplify, review fixes on `b5f8e77`):
> +`miniplayer/constants.ts` (18, import-free layout-metrics leaf) used by
> `MiniplayerScreen` + every tab list (search/library/history/home/
> downloads/collection; +`insets.bottom` without bottom safe-area);
> recents blank until hydrated; search input `mt-2` dropped; API-key step
> copy singular. Miniplayer section reconciled (hook row added);
> touched sections + rows refreshed to the tree.
> Working tree: **325 files, 43,992 lines**. Re-baseline on commit.
> Structural delta (feat/playlist-shuffle, from `release/4.0` `5eeb2a5`, merged with
> `494e3db`): +`playback/utils/playOrder.ts` (506) + test (685, 48); `usePlayer`
> 1230→1459, `playlistPendingService` 409→500 + test 574→789 (12→20), drawer
> 411→457 (playlist-only shuffle button; SHUFFLING-FROM header + plumbing deleted:
> helpers 236→233 + test 426→424, item 252→243, header 42→40), `CollectionScreen`
> 621→612 + `CollectionAlbumHeader` 234→240 (+1 merged miniplayer inset → 613);
> playback/collections section totals + drifted rows refreshed to the tree
> (playback 76/13,407, collections 8/1,591, incl. previously unrecorded
> `useColorPrewarm`, `useSkipPreviousState`, `songArtworkUri` rows). Baseline
> hash untouched: full re-baseline stays due as its own commit.
> Working tree: **326 files, 45,689 lines**. Re-baseline on commit.
> Structural delta (feat/playlist-shuffle, follow-up on `e2671cc`): planners
> rebuild the order over all songs, pending included (`playOrder` 506→573 +
> test 685→833 (48→54)); unique manual mediaIds (`usePlayer` 1459→1508,
> `playbackHelpers` 47→50 + test (58, 3), row highlight 243→254, song
> correction 141→155); header share/more remote-visible again (240→243);
> delayed mid-load shuffle apply. Playback 77/13,757, collections 8/1,594.
> Working tree: **327 files, 46,042 lines**. Re-baseline on commit.
> Structural delta (feat/playlist-shuffle, media-id round on `77a1674`):
> manual media-id format moved to `streamHelpers` (mint + parse + queued
> membership, defined once; 190→234 + test 308→368 (20→25)); radio fill
> dedups by song id (`smartQueueService` 787→795); manual-copy taps resume
> (`usePlayer` 1508→1509). Playback 77/13,870. Working tree: **327 files,
> 46,155 lines**. Re-baseline on commit.
> Structural delta (feat/playlist-shuffle, review round on `a1b8cf7`):
> occurrence helpers deleted (unique-index premise) + live-queue inserts
> (`playOrder` 573→596 + test 833→916 (54→55)) + current-order background
> picks (service 500→507 + test 789→906 (20→23), `enqueued` flags deleted,
> `markPlaylistEntryReady`) + reorder sleep re-arm + snapshot-together +
> resume track + nothing-ready rebuild (`usePlayer` 1509→1581) + correction
> fallback 155→162 + row highlight 254→256 + header a11y 243→246;
> drifted `_layout`/home/collection-route/`serverSwitch`/lyrics rows +
> headers refreshed to the tree. Playback 77/14,181, collections 8/1,597.
> Working tree: **328 files, 46,528 lines** (file count corrects the 327
> recorded since `77a1674`). Re-baseline on commit.
> Structural delta (feat/playlist-shuffle, insert-floor fix on `b5f09b9`):
> before-ranked pending entries slot before the current song with no floor
> (manual current anchors on the last playlist song before it;
> `playOrder` 596→635 + test 916→989 (55→58), service test 906→1031
> (23→27): late-start both resolution orders + toggle-off). Playback
> 77/14,418. Working tree: **328 files, 46,765 lines**. Re-baseline on
> commit.
> Structural delta (feat/playlist-shuffle, review fixes on `5d5d6ed`):
> after-ranked inserts search the rank boundary from the manual floor
> (`playOrder` 635→636 + test 989→1038 (58→59), service test 1031→1111
> (27→29)); tap reshuffle reads the setting fresh;
> empty-queue toggles republish the run order with no moves (`usePlayer`
> 1581→1629). Playback 77/14,596. Working tree: **328 files, 46,943
> lines**. Re-baseline on commit.
> Re-baseline (refactor/split-player on `77a0667`, 2026-12-13): dead-code
> removal (commit 1: `enqueue`/`extendQueue`, `syncQueueTokens`,
> `SocialAuthButtons`, `ui/accordion` + `ui/dropdown-menu`,
> `repeatOnceUsed` + setter, `TrackSource` "enqueue", 29 unused imports);
> `usePlayer` split (commit 2: `queueLock` + `playlistReorder` services,
> `useQueueActions`/`usePlaylistPlayback`/`useTransport` hooks, drawer sync
> moved to `playlistReorder`; `CollectionScreen` split into
> `useCollectionPlayback`/`useCollectionActions`); module-level play-op
> counter (commit 3, `queueLock.test` 3). Baseline commit `c7db351`:
> **333 files, 46,672 lines** (`wc -l`); playback 83/14,741, collections
> 10/1,686, components 21/2,257, auth 21/2,031. Suites 699 green.
> Legend: rows ending in `†` describe files not individually read end-to-end; the responsibility
> is inferred from the file path plus its verified exported symbols. All other rows were read during
> the audit. Line counts are exact in every row.

> Structural delta (uncommitted, feat/settings-redesign commit 1, header menu):
> +`components/ui/header-menu.tsx` (66, shared ellipsis dropdown: Account/Settings)
> +`lib/settingsBack.ts` (57, origin-tab back resolution);
> -`features/profile/components/` (`ProfileAvatar` + barrel, 50 lines; no other callers);
> Home/Search/Library headers drop the avatar for the far-right HeaderMenu;
> Settings/Account/Server/Developers back navigates via the `from` param (tabs
> default `initialRoute` backBehavior sent `router.back()` to Home).

> Structural delta (uncommitted, feat/settings-redesign commit 2, Settings/Account/cache):
> +`components/ui/confirm-dialog.tsx` (66, shared confirm dialog);
> +`playback/utils/cacheSize.ts` (66, pure rules) + `cacheSize.test.ts` (101, 11 tests)
> +`playback/services/cacheSizeStorage.ts` (37, `@sonic_cache_size_bytes`);
> +`settings/components/SettingsSection.tsx` (26) + `CacheSizePicker.tsx` (63);
> `playerSetup.ts` 114→139 (persisted cache size + shared in-flight setup);
> `SettingsRow` is now a divider-free in-card row (93→117, optional `onPress`);
> `SettingsScreen` 165→348 (grouped Playback/Server/Admin/About cards, cache
> picker sheet, stop-first clear-cache); `ProfileScreen` 167→108 (initial
> avatar, confirmed sign-out). Native check (@rntp/player 5.13 Android):
> destroy+setup does not guarantee a cache rebuild with a new size in-process
> (SimpleCache built once in service onCreate; destroy only releases the
> controller), so the UI says "Applies after the app is fully closed";
> `clearCache()` deletes every key with no player coordination, so Clear
> cache stops playback first (owner-approved). Suites 764 green.

> Structural delta (uncommitted, feat/settings-redesign commit 3, remove Downloads):
> -`(tabs)/processing.tsx` route + tab (tabs are now Home/Search/Library);
> -`features/processing/` screen-only code (`ProcessingScreen`, `ProcessingJobCard`,
> `useProcessingJobs`, `useJobActions`, `types/`, `utils/song.ts`, barrel;
> `getDisplayStatus` removed from `utils/progress.ts` 42→27). Kept on purpose:
> `useJobStore`, job polling (`pollingResolver` et al.), and `useJobProgress`
> (player loading indicator). Processing/Downloads-tab comments updated to the
> shared job store. Working tree: **337 files, 49,956 lines**.

> Structural delta (uncommitted, feat/settings-redesign follow-up: dropdown/popover/cache/back):
> +`components/ui/dropdown-menu.tsx` (182, reusables-style wrapper; content inside a
> full-screen overlay so outside taps close it); `header-menu.tsx` 66→64 rebuilt on the
> wrapper (no direct primitive imports). Dark `popover` token 3.9%→9% lightness in
> `global.css` + `lib/theme.ts`; dropdown content + `SettingsSection` card use
> `bg-popover` (`background`/`card` unchanged). Cache-size selection now only saves
> (+ error toast on failure; "Applies after the app is fully closed"): `stop()`/
> `recreatePlayer()`/confirm removed from the picker path, `cacheSizeApplyAction` +
> its 4 tests deleted (`cacheSize.ts` 66→51, test 101→66/7 tests); shared in-flight
> `setupPlayer()` and the stop-first Clear cache flow unchanged. Back chain fixed:
> Settings passes its origin tab to Server/Meet-the-dev and they hand it back as
> `from` on return (`settingsBack.ts` 57→86: +`parseSettingsOriginTab`/
> `settingsBackRoute`, -'account' origin); tab backBehavior unchanged. Picker copy:
> "Streamed audio kept on this device". Working tree: **338 files, 50,081 lines**.
> Suites 760 green, `tsc --noEmit` clean.

> Structural delta (uncommitted, feat/settings-redesign follow-up 2, native stack transition):
> Settings/Account/Server/Meet-the-dev moved `(tabs)/settings/*` + `(tabs)/about/developers`
> → root `app/settings/*` + `app/about/developers` (same URLs), registered in the root
> Stack with `slide_from_right` like admin-users; hidden tab entries removed
> (collections/song unchanged). `lib/settingsBack.ts` deleted: `from` params, header-menu
> `from` prop, and custom BackHandlers removed — back is `router.back()` (Server keeps
> only its hardware cancel of a pending switch confirmation). Stack-breakage fixes:
> admin route guards now bounce via `AdminSettingsBounce` (pop to the Settings entry
> already below instead of `Redirect` stacking a second Settings; hooks' back-or-replace
> verified duplicate-free), and AuthGuard `dismissAll()`s before the login replace so
> sign-out/server-switch leave no stale screen (playback stop also clears the
> miniplayer); guard test segments updated to root-stack shapes. `SettingsRow` icons are
> plain ~20px (no tile), `tone` prop removed (pending badge stays); Settings/Server/
> Meet-the-dev cards are borderless `bg-popover` (inputs, buttons, notice banners, and
> the dropdown keep their borders). Working tree: **338 files, 49,927 lines**. Suites 760 green.

> Structural delta (uncommitted, feat/settings-redesign follow-up 3, miniplayer placement):
> AuthGuard `dismissAll()` now runs only when `router.canDismiss()` (skipped when already
> at the first screen). `MiniplayerScreen` moved from the root AuthGuard into
> `(tabs)/_layout` (authenticated-only condition kept; `PlaybackSync` stays in AuthGuard):
> it now shows only on screens with the bottom tab bar, and root-stack screens cover it
> while sliding over (tabs) — no pathname list. Root-stack screens (Settings, Account,
> Server, Meet the dev, admin screens) dropped the miniplayer bottom clearance
> (`paddingBottom: 110` / 118px footprint) for safe-area inset + spacing
> (`max(insets.bottom, 8) + 16`); tab screens, collections and song pages keep theirs.
> Working tree: **338 files, 49,939 lines**. Suites 760 green, `tsc --noEmit` clean.

> Structural delta (uncommitted, feat/settings-redesign follow-up 4, review fixes):
> Cache-size picker disabled until preference hydration (provisional default no
> longer suppresses a selection); Clear cache waits for native idle+empty queue
> before deleting and toasts "Cache clearing requested" (no completion ack in
> @rntp/player 5.13); Meet-the-dev socials regain a transparent 44px target.
> Doc corrections: `cacheSize.ts` tree line drops the apply-decision claim;
> `playerSetup`/`cacheSizeStorage` rows state selection does not call
> `recreatePlayer()` (callers own server switching and dead-player recovery).
>
> Structural delta (uncommitted, feat/album-search, iTunes album search):
> +`search/components/AlbumListCard.tsx` (89, 64px album rows: no gestures/
> queue/drawer, tap opens the remote collection) +`search/utils/itunesHelpers.test.ts`
> (81, 4 tests for `mapItunesAlbumResult`); `types/index.ts` 47→61
> (`ItunesAlbumResult` + `SearchEntity`), `itunesHelpers.ts` 16→33 (pure album
> mapper), `itunes.api.ts` 43→66 (`searchItunesAlbums`, entity=album, no YTM
> fallback), `useSearchQuery.ts` 32→48 (entity param, per-entity query keys),
> `SearchSourceChips.tsx` 52→93 ("Default"→"iTunes" + Songs/Albums filter, hidden
> on YTM), `SearchScreen.tsx` 263→298 (searchType state, album rows/empty-state/
> placeholder, album → remote collection). Search section reconciled (27 files,
> 1,867 lines; header corrects 3 lines of drift). Suites 764 green,
> `tsc --noEmit` clean, lint clean on touched files.
> Working tree: **340 files, 50,278 lines**. Re-baseline on commit.
>
> Structural delta (uncommitted, feat/artist-search, iTunes artist discovery):
> +`search/components/ArtistListCard.tsx` (65, 64px non-interactive artist rows:
> circular avatar + `Artist • genre` subtitle, no tap affordance);
> `types/index.ts` 61 (SearchEntity + `artist`, `ItunesArtistResult` metadata
> optional), `itunesHelpers.ts` 33→48 (pure artist mapper), `itunes.api.ts`
> 66→89 (`searchItunesArtists`, entity=musicArtist, no YTM fallback),
> `useSearchQuery.ts` 48→51 (artist branch, per-entity keys),
> `SearchSourceChips.tsx` 93→108 (+Artists pill, explicit selection checks),
> `SearchScreen.tsx` 298→306 (artist rows/empty-state/placeholder),
> `itunesHelpers.test.ts` 81→131 (7 tests). Search section reconciled (28
> files, 2,046 lines). Suites 767 green, `tsc --noEmit` clean, lint clean on
> touched files.
> Working tree: **341 files, 50,457 lines**. Re-baseline on commit.
>
> Structural delta (uncommitted, feat/artist-page, Artist detail page):
> +`src/features/artist/` slice (14 files, 1,876: types, pure `artistHelpers`
> + test (25 tests), `artist.api` (iTunes Lookup catalog + resolve-by-name +
> fail-open Deezer enrichment), `useArtist` hooks (30min stale), hero/sticky
> header/song-row/top-songs/discography/related/skeleton components,
> `ArtistScreen`) +`app/(tabs)/search/artist/[id].tsx` route (5) registered in
> the search nested Stack (`_layout` 16→17); `ArtistListCard` 65→88 (tap opens
> Artist page), `SearchScreen` 306→316 (`handleArtistPress`), `CollectionScreen`
> 361→370 (`from=artist` tab-switch back + 3 zero-behavior lint fixes). Sections
> reconciled: artist 14/1,876 (new), app 27/1,139 (header corrected), search
> 28/2,079, collections 10/1,679. Suites 792 green, `tsc --noEmit` clean, lint
> clean on touched files.
> Working tree: **356 files, 52,381 lines**. Re-baseline on commit.
>
> Structural delta (uncommitted, feat/artist-page follow-up, chip hierarchy +
> Deezer artist search): +`search/api/deezerSearch.api.ts` (27,
> `searchDeezerArtists`) +`search/utils/deezerHelpers.ts` (32, pure Deezer → row
> mapper) +`deezerHelpers.test.ts` (75, 4 tests); `types/index.ts` 61 (row
> source + `deezer`), `useSearchQuery.ts` 51→56 (entity-first keys, Deezer→iTunes
> artist fallback), `SearchSourceChips.tsx` 108→110 (entity row primary, source
> row Songs-only), `SearchScreen.tsx` 316→325 (ungated mode flags, Deezer rows
> resolve-by-name with portrait on frame 1). Search section reconciled (31
> files, 2,229 lines). Suites 796 green, `tsc --noEmit` clean, lint clean on
> touched files.
> Working tree: **359 files, 52,531 lines**. Re-baseline on commit.
>
> Structural delta (uncommitted, feat/playlist-ondemand-library, on-demand
> playlist downloads + Library redesign): pending playlist tracks start
> downloads on demand (`resolveDownload` dep over `resolveStream({ songId })`
> + run-scoped `shouldAbort`; `playbackApi` 99→102) through a windowed single
> loop reusing the list planner (`PLAYLIST_RESOLVE_WINDOW` (5) in `listQueue`
> 429→437; service 527→640 + test 1111→1372 (29→34)); top-ups on start,
> transitions (`listQueueService` 901→913), taps, toggles
> (`usePlaylistPlayback` 672→702), drawer reorder (`playlistReorder` 263→266)
> + removal (drawer 425→427); orphaned `nextBackgroundPick` removed
> (`playOrder` 685→654 + test 1170→1155 (65→63)); `streamHelpers` 234→235 +
> `playback/types` 211 (comment-only), barrel 44→45. Library:
> -`components/LibraryFavoritesCard.tsx` (54); +`utils/favoritesFirst.ts` (54,
> Favorites-first ordering) +`favoritesFirst.test.ts` (74, 7 tests); heart tile
> (`PlaylistArtwork` 56→66), no Favorites menu + Share removed
> (`LibraryScreen` 264→268), compact empty hint (`LibraryEmptyState` 35→67),
> items 46→50 / 40→44, skeleton 33→30, `library/types` 53→54. Sections
> reconciled: library 16/1,347, playback 92/18,441. Suites 810 green,
> `tsc --noEmit` clean.
> Working tree: **360 files, 53,086 lines**. Re-baseline on commit.
>
> Structural delta (uncommitted, feat/playlist-ondemand-library, playlist
> sharing): `Playlist`/`PlaylistWithSongs` gain `shareId`; create payload
> split (no `isPublic`) while update keeps it; `libraryApi` gains shared
> `preview`/`save` (`types` 54→92, `api` 70→91). `SHARE_LINK_BASE` moved to
> neutral +`lib/shareLinkBase.ts` (7). New pure `library/utils`:
> +`playlistShareLink` (87) + test (140, 11), +`shareErrors` (62) + test
> (105, 8), +`sharePlaylist` (44). Toast silence for sharing failures (URL +
> code suppression; `requestPolicy` 87→111 + test 182→224 (13→15),
> `apiClient` 368→372). Share/Stop-sharing menu + publish dialog
> (`LibraryScreen` 268→349, +`SharePlaylistDialog` 69); modal create/edit
> split (`AddPlaylistModal` 196→198, mapped edit-failure toasts,
> `useCollectionActions` 218→222 + `Collection`/`useCollection` shareId
> threading 100→102/163→164). Receiving: +`app/(tabs)/p/[id]` (10) +
> +`app/+native-intent.ts` (22) + tab registration 234→235 rendering
> +`SharedPlaylistScreen` (350); barrel 19→20; song `shareLink` 73→75 (moved
> import). Sections reconciled: app 29/1,172, api 3/707, collections
> 10/1,686, library 23/2,347, lib+css 6/300, song 4/434. Suites 831 green,
> `tsc --noEmit` clean.
> Working tree: **370 files, 54,205 lines**. Re-baseline on commit.
>
> Structural delta (uncommitted, feat/playlist-ondemand-library, detail-screen
> share fix): drawer + header Share ran the dead `MEDIA_URL` playlist link.
> Both now run one pure decision (+`utils/playlistShareAction` (47) + test
> (103, 5): hide for system, empty guard, sheet, owner dialog, non-owner
> legacy toast); owner-private confirms publishing (PATCH, collection
> refetch, sheet with the returned id, mapped errors); header delegates via
> props. Old `MEDIA_URL` playlist path removed from both copies
> (`useCollectionActions` 222→280, header 246→224, `CollectionScreen`
> 370→386); `SELF_HOST_IMPACT` share rows corrected. Suites 836 green,
> `tsc --noEmit` clean. Collections reconciled (12/1,888).
> Working tree: **372 files, 54,407 lines**. Re-baseline on commit.
>
> Structural delta (uncommitted, feat/playlist-ondemand-library, deep-link
> target fix): shared-playlist/song links lost their target in the boot/auth
> guards (`/p` → `/login` → hard-coded `/home`). `+native-intent` now records
> the link target (+`lib/deepLinkTarget` (98) + test (123, 11): `/p/<id>` +
> `/song/<id>` extractor in https/sonic/bare forms + pending slot);
> `authGuardAction` lands on the pending target instead of `/home` and the new
> pure `consumePendingTarget` keeps it through setup/init/Login and consumes
> it on use or settle (`setupNavigation` 379→418, test 1287→1472 (+6, §13),
> barrel +1; `_layout` 537→555 wires get/consume with one typed-routes escape
> in `dispatchNav`; `+native-intent` 22→36; `planSetupCompletion` narrowed to
> its literal return). Sections reconciled: app 29/1,204, lib+css 8/521,
> server 40/13,309 (absorbs a 19-line pre-existing header slip: rows already
> summed to the true 13,084 at HEAD). Suites 853 green, `tsc --noEmit` clean.
> Working tree: **374 files, 54,885 lines**. Re-baseline on commit.
>
> Structural delta (uncommitted, feat/playlist-ondemand-library, modal polish +
> Favorites delete guard): `Input` gains `underlineColorAndroid="transparent"`
> + amber selection/cursor + visible dark placeholder (`input` 29→40; search
> field same fix, 325→328; auth/server callers unchanged — explicit props
> win). `AddPlaylistModal` restyled to the Delete-dialog language (card,
> rounded-2xl, centered header, equal footer buttons, app-idiom labels, shared
> field styling, name 150 / description 255 maxLength + near-limit counter,
> scrollable keyboard-safe content, create-only autofocus, tidy Public row
> hidden for system; 198→234 +`utils/playlistFormLimits` (30) + test (53, 5)).
> `SharePlaylistDialog` rebuilt on shared `ConfirmDialog` (69→37; dialog gains
> amber + pending support, 66→78; existing call sites unaffected). Delete is
> never offered for Favorites: +`utils/playlistGuards` (27) + test (57, 5)
> `canDeletePlaylist` gates the Library menu + both confirm handlers; the
> collection drawer hides Edit/Delete for Favorites and Share resolves
> Favorites by id-or-flag (`useCollectionActions` 280→297; `LibraryScreen`
> 349→359). Suites 863 green, `tsc --noEmit` clean. Sections reconciled:
> components 24/2,584 (absorbs a 10-line pre-existing header slip: true HEAD
> was 2,561), collections 12/1,905, library 27/2,528, search 31/2,232.
> Working tree: **378 files, 55,109 lines**. Re-baseline on commit.
>
> Structural delta (uncommitted, feat/playlist-ondemand-library, Favorites
> shares + modal size restore): Favorites shares and edits like every
> playlist — only Delete stays withheld. `playlistShareAction` drops the
> 'hide' branch + `isSystem` input (43, test 86, 4 tests); the Library
> long-press menu opens for Favorites (Share/Edit/Stop-sharing, Delete still
> gated + confirms refuse); the collection drawer shows Share + Edit for the
> owner on Favorites with no Delete; the edit form shows the Public switch
> for system playlists but keeps NAME read-only ("Favorites can't be
> renamed") and never sends it (`useCollectionActions` 297→284).
> `AddPlaylistModal` restored to the original size (full-width card,
> original field heights, description min-h 80, no ScrollView/max-h: the
> scrollbar was the multiline TextInput's native Android indicator past its
> height cap — the box now grows unbounded with text, maxLength bounding it
> — 234→237). Share dialog unchanged (already scrollbar-free). Suites 862
> green, `tsc --noEmit` clean. Sections reconciled: collections 12/1,871,
> library 27/2,531. Working tree: **378 files, 55,078 lines**. Re-baseline
> on commit.
> Structural delta (fix/song-deep-link-reentry + fix/audit-fixes-batch-1):
> behavior-only edits, no files added/moved — `/song/[id]` resolver keys on
> `source|id` with attempt lifecycle + focus re-entry and home-first
> `/player` push; playlist add/delete invalidate `["collection", …]` +
> `["playlistIdsBySong", …]`; `usePlayer` setup-mutex removal;
> `HorizontalSongCard` album share on `SHARE_LINK_BASE`; `shouldSkipRefresh`
> skips `/auth/refresh`; `OTAUpdateScreen` interval cleanup. Suites 895
> green, `tsc --noEmit` clean. Sections reconciled: api 3/734, app 29/1,213,
> app-validations 7/1,062, library 27/2,541, playback 92/18,435, song 4/536.
> Working tree: **378 files, 55,246 lines**. Re-baseline on commit.
> Structural delta (fix/audit-fixes-batch-1 review fixes): behavior-only
> edits — remote album `/collections/<id>?isRemote=true` capture through
> login; stop-safe `isCurrent` checks in `playNext`/`addToQueue`; player
> artwork at controls width (width − 56, 0.44H cap, 8% upward bias).
> Sections reconciled: lib 7/498, playback 92/18,444. Working tree:
> **378 files, 55,291 lines**. Re-baseline on commit.
> Structural delta (feat/collection-redesign, on `7f1daab`):
> +`CollectionSkeleton` (126, static loading skeleton); Collection page
> redesign — top-anchored artwork-tint wash (`primary`, 460pt), skeleton
> loading with on-screen Back in loading/error states, immediate-paint hero
> (amber Play/Pause/Resume pill, description + Public/Private pill +
> year/genre meta, Favorites heart tile), touch-safe scrolled Play/Pause in
> the sticky header, album track-number rows + durations + row-drawer close
> fixes, remote-album Share link (`useCollectionActions` 284→302; header
> 224→249, row 239→294, sticky 186→258, screen 386→445). `tsc --noEmit`
> clean; node suites 897 green; lint clean on `src/features/collections`.
> ARCHITECTURE §7 refreshed in full from `wc -l` (absorbs pre-existing drift
> in app/components/library/search/playback et al.): collections 13/2,226.
> Working tree: **384 files, 56,759 lines**. Re-baseline on commit.
> Polish (feat/collection-redesign, on `31ea20e`): hero artwork
> `min(0.62·width, 280)` (header + skeleton), non-blanking arrival settle
> (cover 0.45→1; reduced-motion settled), artwork-accented buttons via
> `controlTintFor` + `tinycolor.mostReadable` (amber fallback; hero pill,
> sticky circle, active shuffle), plain-`ScrollView` loading state, sticky
> Play optical `ml-0.5` (header 249→324, sticky 258→265, screen 445→462).
> `tsc --noEmit` clean; suites 897 green; lint clean on collections.
> Working tree: **384 files, 56,858 lines**. Re-baseline on commit.
> Fixes (feat/collection-redesign, on `ac447a4`): artwork accent no longer
> falls back to amber — `controlTintFor` as-is, neutral `#2a2a2a` while
> extracting, headers animate neutral→accent ~200ms (cache hits settled),
> palette warmed in `useCollection` on data arrival; remote-album share
> failures toast; loading skeleton wrapped as an accessible progressbar;
> hero/sticky controls bound to the INSTALLED queue via pure
> `deriveCollectionControlState` (+test; pending = busy/no-op, installed =
> `currentTrack !== null` on meta match). Header 324→354, sticky 265→296,
> screen 462→478, `useCollection` 164→170. Suites 902 green, lint clean on
> collections. Working tree: **386 files, 57,103 lines**. Re-baseline on commit.
> Regression fix (feat/collection-redesign, on `c14c931`):
> `deriveCollectionControlState` pending branch now returns `idle` when
> status is `error`/`idle` (startup-failure/dead-service leaves meta set,
> no track installed) so Play retries instead of a stuck disabled Loading;
> stale `playing`/`loading` stay `pending` (util 51→61, test 109→137,
> 6 tests). Suites 903 green. Working tree: **386 files, 57,141 lines**.
> Re-baseline on commit.
> Docs refresh (2026-12-20, branch `docs/readme-refresh`): docs-only, no `src/` changes.
> Working tree re-verified (`find src -type f` + `wc -l`): **386 files, 57,141 lines**.
> Baseline hash above unchanged (not re-baselined).
> Rename/share cleanup (uncommitted, 2026-12-20, on `ce61675`):
> +`lib/shareLink.ts` (62) + `shareLink.test.ts` (79, 6 tests) — link-only
> share payload routed through `shareSong`/`sharePlaylist`/
> `HorizontalSongCard`/`useCollectionActions`; app display name →
> `Sonic Music`; build-time server seed removed (no `BAKED_SERVER_URL`, no
> `EXPO_PUBLIC_*` reads). Working tree: **388 files, 57,244 lines**.
> Share-itunes-id (uncommitted, 2026-12-20, on `2d0bee9`): behavior-only,
> no files added/moved — ytm song share links carry a valid iTunes id as
> preview-only `&it=` when the row already holds both ids (app ignores
> `it`; malformed values dropped at capture); `shareLink` 75→107 (+test
> 138→190, 15), `shareSong` 35→38, `deepLinkTarget` 108→128 (+test
> 149→193, 16); PlayerScreen + collection `SongListCard` already pass
> both fields, other song rows pass both source-aware (single identity
> today). Suites 916 green. Working tree: **388 files, 57,414 lines**.

## `src/api` — 3 files, 732 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/api/apiClient.ts` | 370 | Shared Axios client: `BASE_URL`/`MEDIA_URL` (runtime-settable via `setApiServerUrl`), auth + device-ID interceptors, 401 refresh queue (generation-tagged, takeover, ownership-guarded, captured-URL + stamped save, network failures preserve the session; login 401s skip refresh, inline-error screens skip toasts — see `requestPolicy`; refresh no longer touches the progress-sync header) |
| `src/api/requestPolicy.ts` | 119 | Pure apiClient policy: login + refresh refresh-skip + success/error toast suppression for login/signup/admin-users + silent history-token errors + silent lyrics errors (inline states) + silent shared-playlist preview/save + sharing-code skip (publish/unpublish share their URL with plain edits) |
| `src/api/requestPolicy.test.ts` | 243 | `node:test` (17): login/refresh skip vs other-401 refresh (incl. history-token refresh entry), toast suppression matrix (incl. silent history-token + silent lyrics + silent shared-playlist + sharing codes) |

## `src/app` — 29 files, 1,213 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/app/_layout.tsx` | 594 | `RootLayout`: providers, `VersionGuard`/`ServerGuard`/`AuthGuard` (logout/server-switch clears the whole query cache + search recents), always-mounted `Stack` (guards overlay loaders + redirect via `setupNavigation`), `setupPlayer()` (via `ServerGuard`), background boot `/health` setup discovery (one-shot per URL, stale-safe), idle-only auth init (`shouldInitAuth`), AuthGuard lands a pending deep-link target instead of `/home` (`consumePendingTarget` get/clear; one typed-routes escape in `dispatchNav`), gesture-locked `player` (black contentStyle) + `admin-storage` screens, `admin-songs` + `admin-users` screens, `settings/*` + `about/developers` root-stack screens (`slide_from_right`; AuthGuard dismisses the stack (only when `canDismiss()`) before the login replace so sign-out/server-switch leave nothing stale; miniplayer lives in `(tabs)/_layout`, `PlaybackSync` stays here), background handler |
| `src/app/index.tsx` | 10 | Default route renders null; guards own boot routing (single owner per redirect) |
| `src/app/player.tsx` | 4 | Route wrapper rendering `PlayerScreen` as full-screen modal |
| `src/app/notification.click.tsx` | 7 | Notification-tap bounce route redirecting to `/player` |
| `src/app/+native-intent.ts` | 36 | `redirectSystemPath`: `sonic://playlist/<id>` → `/p/<id>` (pure mapper in `library/utils/playlistShareLink.ts`); records `/p/<id>` + `/song/<id>` targets in `lib/deepLinkTarget` (initial + warm); every other path unchanged; never throws |
| `src/app/admin-storage.tsx` | 23 | Admin-guarded route wrapper rendering `AdminStorageScreen` (signed-in non-admins bounce to Settings; root-stack screen so visits never reuse mounted tab state) |
| `src/app/admin-songs.tsx` | 22 | Admin-guarded route wrapper rendering `AdminSongsScreen` (signed-in non-admins bounce to Settings; root-stack screen so visits never reuse a mounted list) |
| `src/app/admin-users.tsx` | 22 | Admin-guarded route wrapper rendering `AdminUsersScreen` (signed-in non-admins bounce to Settings; root-stack screen so visits never reuse a mounted list) |
| `src/app/settings/index.tsx` | 5 | Route wrapper rendering `SettingsScreen` (hub; root-stack screen, `slide_from_right`) |
| `src/app/settings/account.tsx` | 5 | Route wrapper rendering `ProfileScreen` (root-stack screen) |
| `src/app/settings/server.tsx` | 5 | Route wrapper rendering `ServerManagementScreen` (root-stack screen) |
| `src/app/about/developers.tsx` | 4 | Route wrapper rendering `DeveloperScreen` (root-stack screen) |
| `src/app/(auth)/_layout.tsx` | 13 | Auth stack layout (`login`, `signup`, `create-admin`, `server-setup`, `setup-wizard`) |
| `src/app/(auth)/login.tsx` | 5 | Route wrapper rendering `LoginScreen` |
| `src/app/(auth)/signup.tsx` | 5 | Route wrapper rendering `SignupScreen` |
| `src/app/(auth)/create-admin.tsx` | 41 | Post-setup admin signup route: same `SignupScreen` titled "Create admin account" with the memory-only setup token prefilled; leaving clears it |
| `src/app/(auth)/server-setup.tsx` | 5 | Route wrapper rendering `ServerSetupScreen` (first-launch entry + Login review mode) |
| `src/app/(auth)/setup-wizard.tsx` | 5 | Route wrapper rendering `SetupWizardScreen` (first-launch backend setup) |
| `src/app/(tabs)/_layout.tsx` | 238 | Custom tab bar (Home/Search/Library; single-weight `font-heading-medium` labels — active state via color/opacity only) + hidden detail registration (collections/song/p); hosts `MiniplayerScreen` (authenticated only) |
| `src/app/(tabs)/library.tsx` | 4 | Route wrapper rendering `LibraryScreen` |
| `src/app/(tabs)/collections/[id].tsx` | 12 | Route wrapper rendering `CollectionScreen` keyed by collection identity (remount per id\|mix\|isRemote) |
| `src/app/(tabs)/home/_layout.tsx` | 85 | Feed/Recents `Tabs` with `TabHeader` top tabBar (lazy, freezeOnBlur off, fade, back-to-Feed) |
| `src/app/(tabs)/home/index.tsx` | 31 | Feed tab: renders `HomeFeedScreen` with `play()` wiring (pads under top tabBar) |
| `src/app/(tabs)/home/recents.tsx` | 24 | Recents tab: renders `HistoryScreen` + invalidates listening-history on focus (tab stays mounted) |
| `src/app/(tabs)/search/_layout.tsx` | 17 | Search nested-stack shell (`index` + `artist/[id]`, slide-from-right) |
| `src/app/(tabs)/search/artist/[id].tsx` | 5 | Route wrapper rendering `ArtistScreen` |
| `src/app/(tabs)/search/index.tsx` | 5 | Route wrapper rendering `SearchScreen` |
| `src/app/(tabs)/song/[id].tsx` | 13 | Route wrapper rendering `SongDeepLinkRouteScreen`, keyed on `source|id` so a different link remounts the resolver |
| `src/app/(tabs)/p/[id].tsx` | 10 | Route wrapper rendering `SharedPlaylistScreen` keyed by share id (remount per link) |

## `src/components` — 24 files, 2,590 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/components/AnimatedPressable.tsx` | 337 | Reanimated pressable primitive with scale/opacity feedback † |
| `src/components/AudioWave.tsx` | 94 | Audio waveform visual component † |
| `src/components/GradientText.tsx` | 50 | Masked-view gradient text (used by library headers) † |
| `src/components/MarqueeText.tsx` | 254 | Overflow-only UI-thread text marquee (phase hold/scroll loop, rest-state left-edge-opaque mask, play-gated, reduce-motion static, explicit-width measurer) |
| `src/components/marqueeDecision.ts` | 28 | Pure marquee overflow decision (container/text widths + reduce motion, 1px tolerance) + `getMarqueeMaskColors` rest/scrolling stops |
| `src/components/marqueeDecision.test.ts` | 59 | `node:test` (7): fit/overflow, 1px tolerance, unlaid container, reduce motion, mask colors rest vs scrolling |
| `src/components/RemoteSongListCard.tsx` | 360 | Swipeable song row with gesture-handler + haptics † (song share passes both ids source-aware; Cleaned rows hold one identity today) |
| `src/components/SectionTabs.tsx` | 93 | Generic segmented tab switcher (generic keys, optional counts, spacing override) shared by Manage Songs + Users; no conditionally-set CSS variables (conditional shadow-* crashes css-interop dev warnings) |
| `src/components/useKeyboardAwareScroll.ts` | 137 | Android-only keyboard hook: live keyboard-height bottom padding + measured focus scroll sequenced after range growth (auth + server) + focus-time metrics re-sync |
| `src/components/ui/alert-dialog.tsx` | 158 | Alert-dialog primitive over `@rn-primitives/alert-dialog` † |
| `src/components/ui/avatar.tsx` | 38 | Avatar/Image/Fallback primitives † |
| `src/components/ui/button.tsx` | 106 | Button + text variants (`cva`) † |
| `src/components/ui/card.tsx` | 52 | Card + header/title/description/content/footer † |
| `src/components/ui/confirm-dialog.tsx` | 78 | Shared centered confirm dialog (Cancel outline + destructive/primary/amber confirm, pending spinner + Cancel lock) over `@rn-primitives/alert-dialog` |
| `src/components/ui/dialog.tsx` | 140 | Dialog primitive over `@rn-primitives/dialog` † |
| `src/components/ui/dropdown-menu.tsx` | 182 | Dropdown-menu primitives over `@rn-primitives/dropdown-menu` (full-screen overlay content; outside tap closes) |
| `src/components/ui/header-menu.tsx` | 128 | Shared far-right header ellipsis dropdown (Account/Settings/Sign out entries) on the dropdown-menu wrapper; single root `View` with `-mr-3` shifts the whole menu 12px right of the hosts' 16px (`px-4`) content edge, narrow centered `h-10 w-7` trigger puts its dots on that edge line, dropdown right edge pulled back onto it with `alignOffset={-12}`; Sign out opens a destructive `ConfirmDialog` (pending-locked; token-removal failure shown in-dialog with retry) |
| `src/components/ui/icon.tsx` | 57 | Lucide-icon wrapper with NativeWind `className` support |
| `src/components/ui/input.tsx` | 40 | Styled `TextInput` wrapper (transparent Android underline, amber selection/cursor, visible dark placeholder; callers override) † |
| `src/components/ui/native-only-animated-view.tsx` | 23 | Reanimated view for native-only animation † |
| `src/components/ui/progress.tsx` | 81 | Progress bar with web/native indicators † |
| `src/components/ui/skeleton.tsx` | 11 | Skeleton placeholder † |
| `src/components/ui/tabs.tsx` | 68 | Tabs primitives over `@rn-primitives/tabs` † |
| `src/components/ui/text.tsx` | 88 | Text variants (`cva`) + class context † |

## `src/lib` + `src/global.css` — 10 files, 762 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/lib/theme.ts` | 80 | `THEME` + `NAV_THEME` color tokens (dark popover 9% lightness) |
| `src/lib/utils.ts` | 5 | `cn()` class-name merger |
| `src/lib/tabTransitions.ts` | 67 | Tested tab-transition stops/evaluators + `getActiveTabName()` (wired in `(tabs)/_layout`) |
| `src/lib/tabTransitions.test.ts` | 82 | `node:test` (11): switch/push stops at -1/±0.5/0/clamp, active-tab derivation |
| `src/lib/shareLinkBase.ts` | 7 | `SHARE_LINK_BASE` (neutral home for song + playlist share links) |
| `src/lib/shareLink.ts` | 62 | Link-only share payload + `shareLinkOnly()` (Android `message`, iOS `url`, item title; RN resolved lazily, deps injectable for tests) |
| `src/lib/shareLink.test.ts` | 79 | `node:test` (6): payload shape per platform + dispatch with mocked Platform.OS/Share |
| `src/lib/deepLinkTarget.ts` | 128 | Pending deep-link target: `/p/<id>` + `/song/<id>` + remote `/collections/<id>?isRemote=true` extractor (https/sonic/bare forms, query preserved except a malformed preview-only song `it` param, which is dropped) + get/set/clear slot (neutral home for `+native-intent` capture and AuthGuard consume) |
| `src/lib/deepLinkTarget.test.ts` | 193 | `node:test` (16): extractor matrix (forms, strict playlist id, song query incl. valid/malformed preview-only `it`, remote-album capture/rejects, garbage) + slot round-trip |
| `src/global.css` | 59 | NativeWind global stylesheet entry (dark `--popover` 9% lightness) |

## `src/features/Toast` — 3 files, 314 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/Toast/components/ToastProvider.tsx` | 227 | Pill-style toast provider + `useToastContext` (default position top at `insets.top + 12`; container zIndex/elevation 10000, above the bottom sheet) |
| `src/features/Toast/hooks/useToast.tsx` | 57 | `useToast()` typed wrapper (top-positioned) + `withToast()` async helper |
| `src/features/Toast/utils/toastSingleton.tsx` | 34 | `toastImperative` singleton for non-React call sites |

## `src/features/about` — 2 files, 144 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/about/screens/DeveloperScreens.tsx` | 106 | Developer/about screen with contact + social links (borderless popover quote card, plain social icons) † |
| `src/features/about/utils/developersSocials.tsx` | 36 | `SOCIALS` link list (LinkedIn/X/Instagram/GitHub) † |

## `src/features/app-validations` — 7 files, 1,062 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/app-validations/hooks/useVersionCheck.ts` | 33 | Runs version check on mount + app foreground |
| `src/features/app-validations/screens/MaintenanceScreen.tsx` | 102 | Maintenance gate screen † |
| `src/features/app-validations/screens/OTAUpdateScreen.tsx` | 308 | Foreground OTA download/install/restart flow (`expo-updates`; fake-progress interval cleared in `finally` + on unmount) |
| `src/features/app-validations/screens/UpdateScreen.tsx` | 157 | Native/OTA update prompt (force + optional variants) † |
| `src/features/app-validations/services/versionService.ts` | 187 | Remote config fetch (10s timeout)/cache + `checkAppVersion()` comparison |
| `src/features/app-validations/services/versionService.test.ts` | 221 | `node:test`: fetch timeout + cached fallback + fail-open |
| `src/features/app-validations/store/versionStore.ts` | 54 | Version/OTA status + update-progress state |

## `src/features/artist` — 14 files, 1,882 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/artist/index.ts` | 3 | Public barrel (types, screen, hooks) |
| `src/features/artist/types/index.ts` | 51 | `ArtistCatalog`, `ArtistRelease` + `ReleaseKind`, Deezer candidate/related/enrichment shapes |
| `src/features/artist/utils/artistHelpers.ts` | 158 | Pure `normalizeArtistName()`, `matchDeezerArtist()`, `formatFanCount()`, `chunkSongsIntoColumns()`, `classifyReleaseKind()`, `sortArtistReleases()`, Lookup track/collection mappers |
| `src/features/artist/utils/artistHelpers.test.ts` | 304 | `node:test` (25): fan counts, chunking, name normalize/match, release classify/sort, both Lookup mappers |
| `src/features/artist/api/artist.api.ts` | 185 | `fetchArtistCatalog()` (parallel Lookup song+album), `resolveItunesArtistByName()`, fail-open `fetchDeezerArtistEnrichment()` (7s merged timeout) |
| `src/features/artist/hooks/useArtist.ts` | 52 | `useArtistCatalog()` (`'resolve'`-by-name branch) + `useArtistEnrichment()` (retry-free, independent; 30min stale) |
| `src/features/artist/components/ArtistHero.tsx` | 105 | Portrait hero (300px image + scrim + 32px name) or compact gradient-wash header with 72px badge |
| `src/features/artist/components/ArtistStickyHeader.tsx` | 172 | Static-blur sticky header (opacity-only UI-thread fades, always-visible back button) |
| `src/features/artist/components/ArtistSongRow.tsx` | 186 | Memoized gesture-free 64px song row (ripple press, long-press + ⋮ open `OptionsDrawer`; share passes both ids, iTunes rows carry no youtubeId today) |
| `src/features/artist/components/ArtistTopSongsSection.tsx` | 128 | 100vw paging song columns (4×64px, dots update on momentum end only) |
| `src/features/artist/components/ArtistDiscographySection.tsx` | 106 | Horizontal 160px release rail (`year • kind` subtitles, exact-stride layout) |
| `src/features/artist/components/ArtistRelatedSection.tsx` | 96 | Horizontal circular-portrait rail (Deezer related, hidden when empty) |
| `src/features/artist/components/ArtistSkeleton.tsx` | 112 | Static loading skeleton (hero block + rows + cards, no animation) |
| `src/features/artist/screens/ArtistScreen.tsx` | 224 | Artist page: frame-1 params header, catalog + enrichment queries, artwork prefetch, loading/error/empty states, release/related navigation |

## `src/features/artwork-colors` — 3 files, 243 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/artwork-colors/index.ts` | 8 | Public barrel (service + hook) |
| `src/features/artwork-colors/hooks/useArtworkColors.ts` | 75 | Cache-seeded hook with stale-URL guard |
| `src/features/artwork-colors/services/artworkColorService.ts` | 160 | Palette extraction + 150-entry LRU cache + fallback |

## `src/features/auth` — 21 files, 2,061 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/auth/index.ts` | 31 | Public barrel (screens, hooks, API, validation, pending admin token) |
| `src/features/auth/api/auth.api.ts` | 37 | `authApi`: signup/login/refresh/logout/`getMe`/`historyToken` |
| `src/features/auth/api/auth.types.ts` | 37 | `AuthTokens`, `HistoryTokenResponse`, `User` (incl. optional `role`), login/signup payloads (signup carries optional `setupToken`) |
| `src/features/auth/components/AuthFooter.tsx` | 23 | Auth screen footer link row † |
| `src/features/auth/components/AuthHeader.tsx` | 38 | Auth screen header art + title † |
| `src/features/auth/hooks/useAuth.ts` | 42 | Stable-reference wrapper over `useAuthStore` (incl. quiet `refreshUser`) |
| `src/features/auth/hooks/useLogin.ts` | 44 | Login form state + validation + submit |
| `src/features/auth/hooks/useSignup.ts` | 126 | Signup form state + optional setup-token field (toggle clears, blank-when-shown errors, cross-server submit block) + single server-message toast + redirect |
| `src/features/auth/screens/LoginScreen.tsx` | 155 | Login form UI + back button to Server Setup review + dynamic keyboard padding/scroll wiring |
| `src/features/auth/screens/SignupScreen.tsx` | 210 | Signup form UI (title/subtitle + token prefill props for the admin flow) + "Have an admin token?" toggle with `SecretInput` + dynamic keyboard padding/scroll wiring |
| `src/features/auth/store/authStore.ts` | 191 | Session state: login/signup (returns server message)/logout (after token-removal failure, re-reads the refresh token: still signed in → reject + retry, already gone → finish sign-out)/`checkAuth`/quiet stale-guarded `refreshUser`/`resetAuth` (session ends also clear the native progress-sync header directly) |
| `src/features/auth/utils/refreshError.ts` | 46 | Pure `isNetworkRefreshError()` classifier: network-level refresh failures (no response) preserve the session |
| `src/features/auth/utils/tokenManager.ts` | 186 | JWT expiry decode + `ensureFreshToken()` pre-flight refresh (generation-guarded, takeover, ownership-guarded finally, captured-URL + stamped save; no longer touches the progress-sync header) |
| `src/features/auth/utils/tokenStorage.ts` | 121 | Serialized SecureStore token get/save/clear (history key rides in clear) + generation-stamped `saveTokensIfCurrent`/`saveHistoryTokenIfCurrent` |
| `src/features/auth/utils/validation.ts` | 59 | `validateLogin`/`validateSignup`/`validateSetupToken` field rules + `buildSignupPayload` (token key omitted unless shown) |
| `src/features/auth/utils/validation.test.ts` | 70 | `node:test` (5): shown-blank token error, payload with/without token, trim/lowercase rules |
| `src/features/auth/utils/pendingAdminToken.ts` | 48 | Memory-only wizard → signup setup-token handoff, server-bound reads, explicit clear |
| `src/features/auth/utils/pendingAdminToken.test.ts` | 74 | `node:test` (5): issue-server reads, cross-server unreadability, clearing, replacement |
| `src/features/auth/utils/historyToken.ts` | 182 | History-token lifecycle: `ensureHistoryToken()` (fetch-if-needed via apiClient 401→refresh→retry, generation/server/status-guarded stamped save), `restoreProgressSyncToken()`, `clearProgressSyncHeader()` |
| `src/features/auth/utils/historyTokenPolicy.ts` | 110 | Pure history-token policy: safe JWT exp decode, 7-day refresh rule, usability, history-first/access-fallback header selection, session-currency check |
| `src/features/auth/utils/historyTokenPolicy.test.ts` | 231 | `node:test` (21): expiry decode, refresh rule + boundaries, usability, header selection/fallback, session currency |
## `src/features/collections` — 15 files, 2,604 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/collections/index.ts` | 4 | Barrel (screen, types, hook, API) |
| `src/features/collections/types.ts` | 102 | `Collection`/`CollectionTrack` unified shapes + raw iTunes shapes (`CollectionTrack` carries shareable `youtubeId`/`externalId` + mix `trackKey`; `Collection.isMix`/`shareId`) |
| `src/features/collections/api/collections.api.ts` | 46 | `fetchRemoteAlbum()` via iTunes lookup |
| `src/features/collections/components/CollectionAlbumHeader.tsx` | 354 | Hero header: centered cover `min(0.62·width, 280)` (`PlaylistArtwork` incl. Favorites heart via screen-passed `isFavorite`) with mount-only non-blanking arrival settle (cover 0.45→1, reduced-motion settled), MIX/PLAYLIST/ALBUM eyebrow + Public/Private pill, description, artist/songs/year/genre meta, artwork-accented Play/Pause/Resume/Loading pill + active-shuffle tint (screen-owned toggle/accent via props), glass share/more circles; share for local playlists + remote albums, never mixes; accent animates neutral→accent (~200ms, never amber), pill bound to installed-queue `controlState` |
| `src/features/collections/components/CollectionSkeleton.tsx` | 126 | Static loading skeleton (cover/meta/action/row placeholders, `#161616`/`#282828`, no animation) |
| `src/features/collections/components/SongListCard.tsx` | 294 | Memoized track row with active/remove states (`hideShare` for mixes; youtube/trackKey payloads; screen-passed queue handlers); album track-number column (`trackNumber`/`showArtwork`), list-size artwork + `recyclingKey`, `m:ss` duration, active-only wave subscription (`ActiveAudioWave`), drawer actions close the sheet † |
| `src/features/collections/components/StickyCollectionHeader.tsx` | 296 | Collapsing blur header on scroll (shared `onBack`, no router; `song(s)` subtitle; touch-safe scrolled artwork-accented Play/Pause via threshold-crossing `isScrolled` + `pointerEvents` gate, Play optical `ml-0.5`; accent animates neutral→accent, `controlState`-bound toggle) † |
| `src/features/collections/hooks/useCollection.ts` | 170 | Remote-vs-local fetch + mapping into `Collection` (pending playlist shapes pass through untouched; maps shareable external ids + playlist `shareId`) + pure `mapHomeSectionToCollection`; warms the artwork palette on data arrival |
| `src/features/collections/hooks/useCollectionPlayback.ts` | 107 | Collection playback (split from `CollectionScreen`): Play-all (local via `playPlaylist`, mixes + remote as a list via `playList`, shuffle random starts) + song-press handling (identity taps via `skipToPlaylistIndex` / `skipToListIndex`, single-song identity fallback) + row queue handlers |
| `src/features/collections/hooks/useCollectionActions.tsx` | 300 | Collection actions (split from `CollectionScreen`): rename (`handleUpdatePlaylist`, mapped failure toast), delete (`confirmDelete`, refuses non-deletable), remove song (`handleRemoveSong` + queue sync), new-flow share (`handleSharePress` + publish dialog + collection refetch, pure decision helper, Favorites shares) + more-press drawer (Share + Edit for the owner on Favorites, no Delete); owns edit/delete/share modal state; remote albums share the direct collection link (`SHARE_LINK_BASE/collections/<id>?isRemote=true`, failures toast) |
| `src/features/collections/utils/playlistShareAction.ts` | 43 | Pure detail-screen share decision (sheet/dialog/empty/unavailable, zero imports; system playlists share) |
| `src/features/collections/utils/playlistShareAction.test.ts` | 86 | `node:test` (4): empty guard, sheet (owner + reshare), owner dialog, non-owner legacy toast |
| `src/features/collections/utils/collectionControlState.ts` | 61 | Pure installed-queue control derivation (`idle`/`pending`/`loading`/`playing`/`paused`; not-installed + `error`/`idle` → `idle` for Play-retry, stale `playing`/`loading` → `pending`; zero runtime imports) |
| `src/features/collections/utils/collectionControlState.test.ts` | 137 | `node:test` (6): nothing loaded, other-collection installed, A-loaded+B-pending window, not-installed failure fallbacks (error/idle→idle, playing/loading→pending), installed status mirror, stopped→idle |
| `src/features/collections/screens/CollectionScreen.tsx` | 478 | Collection detail screen (mix branch via `?mix=`; unified `goBack` + focus `BackHandler` (`from=artist` tab-switches to search without resetting its stack); playback in `useCollectionPlayback` (playlist + list commands), rename/delete/remove/share in `useCollectionActions` (+ modal state, incl. share dialog); queue-active via playlist/list meta; youtubeId active match; shared miniplayer list inset; top-anchored `primary` wash, skeleton loading (plain `ScrollView`, no `scrollY` bleed) + on-screen Back in loading/error states, Favorites detection, hero/sticky Play/Pause toggle, `controlTintFor` artwork accent for buttons: `controlTintFor` as-is, neutral while extracting, never amber; skeleton exposed as accessible progressbar; toggle bound via `deriveCollectionControlState`) |

## `src/features/drawer` — 5 files, 272 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/drawer/index.tsx` | 17 | `BottomSheetProvider` + hook/store re-exports |
| `src/features/drawer/components/GlobalBottomSheet.tsx` | 159 | BottomSheet host: back-button, backdrop, snap handling (dynamic drawers keyed by `openId`, snap deferred to BottomSheetView layout + rAF; fixed snap points snap on `[isOpen, openId, snapPoint]`; stale `-1` close events ignored) |
| `src/features/drawer/components/OptionsDrawer.tsx` | 76 | Generic action-list drawer content † |
| `src/features/drawer/hooks/useDrawer.ts` | 15 | `useBottomSheet()` open/close accessor |
| `src/features/drawer/store/drawerStore.ts` | 54 | Drawer open state + content + snap points + monotonic `openId` generation (bumped per `open()`) |

## `src/features/history` — 5 files, 507 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/history/types.ts` | 25 | `ListeningEvent`/`HistorySong`/`HistoryArtist` |
| `src/features/history/api/historyApi.ts` | 22 | `fetchHistory()` paged GET + `deleteHistoryEvent()` |
| `src/features/history/hooks/useHistory.ts` | 32 | Infinite history query + delete mutation |
| `src/features/history/components/HistorySongCard.tsx` | 285 | History row card mirroring the song-row look (48px artwork, ghost icon buttons, played-at line; event rows share youtubeId only — HistorySong has no iTunes id) † |
| `src/features/history/screens/HistoryScreen.tsx` | 143 | History list screen (also the Recents tab) † |

## `src/features/home` — 17 files, 1,915 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/home/index.ts` | 20 | Barrel (screens, components, hooks, API, types) |
| `src/features/home/types/index.ts` | 71 | iTunes RSS V2 feed types + backend home-section types |
| `src/features/home/api/feed.api.ts` | 96 | `fetchTopSongs()`/`fetchTopAlbums()` (25) from Apple RSS + `fetchHomeSection()` from `GET /home/<section>` |
| `src/features/home/hooks/useFeedSections.ts` | 110 | Chart + personalised-section queries (`['home', section]`, persisted hydration, focus-stale refetch) |
| `src/features/home/screens/HomeFeedScreen.tsx` | 211 | Virtualised section `FlatList` composition root (per-section query owners) † |
| `src/features/home/utils/homeFeed.ts` | 180 | Pure mix identity/payload + row mappers + storage-key builder + stored-section parse/restore |
| `src/features/home/utils/homeSectionStorage.ts` | 56 | AsyncStorage persistence for `/home/*` responses (server+user scoped) |
| `src/features/home/utils/homeFeed.test.ts` | 235 | `node:test` (15): identities, payloads, covers, ytm/storage keys, identity-drop + stale-restore rules |
| `src/features/home/components/ContinueListeningCard.tsx` | 177 | Resume card driven by listening history (whole card tappable; no layout spring) † |
| `src/features/home/components/FeedSection.tsx` | 155 | Chart section list with exported header/error states † |
| `src/features/home/components/FeedSkeleton.tsx` | 61 | Feed loading skeletons † |
| `src/features/home/components/HomeFeedHeader.tsx` | 44 | Greeting header (time-of-day greeting + immersive music subtitle) † |
| `src/features/home/components/HorizontalSongCard.tsx` | 188 | Horizontal song card + share links (album share on `SHARE_LINK_BASE`; song share passes both ids source-aware, Cleaned rows hold one identity today; queue handlers passed in; stride export) † |
| `src/features/home/components/TabHeader.tsx` | 54 | Feed/Recents tab switcher (top tabBar) + far-right HeaderMenu † |
| `src/features/home/components/MadeForYouSection.tsx` | 76 | Fixed-order mix row; empty mixes take no slot, heading hides when all empty † |
| `src/features/home/components/MixCard.tsx` | 93 | Per-mix fixed-size slot: skeleton / retry / content (same height) † |
| `src/features/home/components/BecauseYouPlayedSection.tsx` | 88 | YTM-only rows under the response title; hidden empty, shared retry † |
## `src/features/library` — 30 files, 2,792 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/library/index.ts` | 20 | Barrel (screens, hook, components, API, types) |
| `src/features/library/types/index.ts` | 92 | `Playlist` (+`shareId`), `CreatePlaylistPayload` (create lands private) vs `PlayListReqPayload` (update keeps `isPublic`), payloads, `PlaylistWithSongs` (+`playbackToken`, +`shareId`), `PlaylistSong` (+pending `jobId` marker — names no live job), shared-preview/save shapes |
| `src/features/library/api/library.api.ts` | 91 | `libraryApi`: playlist CRUD + song add/remove + lookups + shared `preview`/`save` |
| `src/features/library/hooks/useLibrary.ts` | 126 | Playlists query + all playlist mutations with invalidation (add/remove/delete also invalidate `collection` + `playlistIdsBySong`) |
| `src/features/library/screens/LibraryScreen.tsx` | 369 | Library tab screen: Favorites first in the same list (both layouts), same long-press menu for Favorites (Share/Edit/Stop-sharing; Delete gated + confirm refuses via `canDeletePlaylist`), publish dialog + returned-`shareId` sheet + 0-song guard for the rest, Recents row + compact empty hint, persisted grid/list layout (`store/libraryLayoutStore.ts`) † |
| `src/features/library/screens/SharedPlaylistScreen.tsx` | 350 | `/p/[id]` shared preview: id validation, preview query (skeleton/not-found/unavailable/generic), collage hero, static track rows, save-to-library → invalidate + replace to the new collection † |
| `src/features/library/utils/favoritesFirst.ts` | 54 | Pure Favorites-first ordering (`isFavoritesPlaylist` + `orderFavoritesFirst`, zero imports) |
| `src/features/library/utils/favoritesFirst.test.ts` | 74 | `node:test` (7): id/system matching, nulls, order stability, no-match passthrough |
| `src/features/library/utils/playlistShareLink.ts` | 87 | Pure `/p/<shareId>` link build/validate/parse (https + sonic:// forms) + loose intent mapper (relative `SHARE_LINK_BASE` import — tsc never rewrites `@/` in test emit) |
| `src/features/library/utils/playlistShareLink.test.ts` | 140 | `node:test` (11): build/trim, id validation, https/sonic parsing, redirect mapping + passthrough |
| `src/features/library/utils/shareErrors.ts` | 62 | Pure sharing-error readers (`shareErrorCode`/`shareErrorStatus`, unknown-safe) + action messages (zero imports) |
| `src/features/library/utils/shareErrors.test.ts` | 105 | `node:test` (8): code/status readers, mapped copy incl. publish-400, generic fallback |
| `src/features/library/utils/sharePlaylist.ts` | 47 | `sharePlaylist()` link-only native share with `/p/<shareId>` link (validates first; via `shareLinkOnly()`) |
| `src/features/library/utils/playlistFormLimits.ts` | 30 | Form caps (name 150, description 255) + near-limit counter rule (zero imports) |
| `src/features/library/utils/playlistFormLimits.test.ts` | 53 | `node:test` (5): caps, counter hidden/shown boundary, description cap, garbage |
| `src/features/library/utils/libraryLayout.ts` | 30 | Pure grid/list rules (`parseLibraryLayout` invalid→grid, `toggleLibraryLayout`; zero imports) |
| `src/features/library/utils/libraryLayout.test.ts` | 54 | `node:test` (6): stored values, whitespace, missing/invalid→grid, toggle both ways |
| `src/features/library/store/libraryLayoutStore.ts` | 69 | Zustand persisted layout (`@sonic_library_layout`): sync value, hydration user-write-wins, failed-read retry |
| `src/features/library/utils/playlistGuards.ts` | 27 | `canDeletePlaylist()` (false for Favorites by id or system flag; else true) |
| `src/features/library/utils/playlistGuards.test.ts` | 57 | `node:test` (5): system veto, id veto with/without flag, ordinary, unknown id, nullish |
| `src/features/library/components/AddPlaylistModal.tsx` | 237 | Create/edit-playlist modal (original size: full-width card, base field heights, description min-h 80 growing unbounded — no scrollbar; app-idiom labels, shared field styling, 150/255 maxLength + near-limit counter, equal footer buttons, create-only autofocus, tidy "Public link" row incl. system; system NAME read-only, never sent) † |
| `src/features/library/components/AddToPlaylistDrawer.tsx` | 131 | Bottom-sheet song→playlist picker † |
| `src/features/library/components/DeletePlaylistDialog.tsx` | 78 | Delete confirmation dialog † |
| `src/features/library/components/SharePlaylistDialog.tsx` | 37 | Publish-and-share confirmation on shared `ConfirmDialog` (amber, pending spinner, haptic) † |
| `src/features/library/components/LibraryEmptyState.tsx` | 67 | Empty-library placeholder + compact footer hint under a lone Favorites † |
| `src/features/library/components/LibraryHeader.tsx` | 30 | Library header with add action + far-right HeaderMenu † |
| `src/features/library/components/LibrarySkeleton.tsx` | 30 | Library loading skeleton (grid tiles; Favorites is the first tile) † |
| `src/features/library/components/PlaylistArtwork.tsx` | 66 | Playlist cover art (single/multi-thumb + Favorites heart tile), expo-image memory-disk + recyclingKey † |
| `src/features/library/components/PlaylistGridItem.tsx` | 50 | Grid tile for a playlist (optional menu + Favorites heart) † |
| `src/features/library/components/PlaylistListItem.tsx` | 44 | List row for a playlist (optional menu + Favorites heart) † |

## `src/features/lyrics` — 20 files, 1,513 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/lyrics/index.ts` | 23 | Barrel (view, toggle, hook, store, api, keys, util, types) |
| `src/features/lyrics/types/index.ts` | 16 | `LyricsStatus`, `SyncedLine`, `LyricsResponse` (`GET /song/:id/lyrics` shapes) |
| `src/features/lyrics/api/lyricsApi.ts` | 11 | `lyricsApi.get()` over the shared apiClient (throws on 404/503; states mapped by LyricsView) |
| `src/features/lyrics/api/lyricsKeys.ts` | 8 | `lyricsKeys` factory (`all` + per-song; correctionCaches imports this leaf, never the barrel) |
| `src/features/lyrics/hooks/useLyrics.ts` | 53 | React Query fetch (per-song key, 10-min stale, retry 1, enabled only while open AND id is a backend UUID — optimistic `temp_…` never fetches; `isBackendSongId` predicate) |
| `src/features/lyrics/store/useLyricsViewStore.ts` | 16 | In-memory lyrics-view visibility (`visible`/`setVisible`/`toggle`) |
| `src/features/lyrics/utils/findActiveLineIndex.ts` | 28 | Pure binary-search active-line picker (last `t <= position + lead`, later wins on ties) |
| `src/features/lyrics/utils/findActiveLineIndex.test.ts` | 58 | `node:test` (6): normal, before-first, after-last, empty, equal timestamps, lead |
| `src/features/lyrics/utils/lyricsTheme.ts` | 12 | Active/inactive line opacities (inactive 0.42: AA Large Text 3.0:1 sweep minimum 0.40 on the mid-bright backdrop + margin) |
| `src/features/lyrics/utils/lyricsTheme.test.ts` | 113 | `node:test` (21): 19-base 3.0:1 (AA Large) sweep via the playerGradient helpers on the mid-bright backdrop + 0.38-fails pin + active pin |
| `src/features/lyrics/utils/activeLineNotify.ts` | 41 | Pure tracker-notify decision (computed vs held index, seek-settle window) |
| `src/features/lyrics/utils/activeLineNotify.test.ts` | 110 | `node:test` (5): normal advance, same index, song-change adopt, failed-seek heal, settle window + boundary |
| `src/features/lyrics/utils/settleDecision.ts` | 28 | Pure snap-vs-glide settle decision (reopen/layout/pause gating) |
| `src/features/lyrics/utils/settleDecision.test.ts` | 58 | `node:test` (6): glide advance, reopen snaps (both paths), hidden/unlaid/pause gates |
| `src/features/lyrics/components/ActiveLineTracker.tsx` | 70 | Null-rendering 0.25s progress follower (notifies when computed differs from the container's HELD index outside the settle window; `LEAD_MS` 200) |
| `src/features/lyrics/components/LyricsStates.tsx` | 87 | Loading skeleton (opacity pulse, static under reduce motion) + empty/instrumental/error+retry states |
| `src/features/lyrics/components/LyricsToggleButton.tsx` | 32 | Footer MicVocal toggle (accent + 2.25 stroke when on; label + selected state; no PlayerControls import) |
| `src/features/lyrics/components/LyricsView.tsx` | 149 | Container picking synced/plain/states (holds activeIndex + seek-settle window, resets index on hide, entering-fade list keyed per song, temp-id skeleton unless playback status is 'error' → empty, 404→empty, error→retry, tracker only while visible, PlainLyrics keyed per song) |
| `src/features/lyrics/components/PlainLyrics.tsx` | 22 | Unsynced scroll text (16/64 content padding) + muted "not synced" caption (no highlight/seek) |
| `src/features/lyrics/components/SyncedLyrics.tsx` | 578 | Auto-scrolling synced list, UI-thread throughout (rows observe the activeIndex SharedValue directly, 220ms opacity, zero cell re-renders, row a11y label/hint; Animated.FlatList + animated scroll handler, runOnUI snap/glide scrollTo (700ms sheet ease), layout-gated settle via `resolveSettleSnap`, dynamic 0.35H/0.48H edge-clear padding, 40/20/15 tuning, measured-offset fallback scrollToIndex (animated respects reduce motion), retry cancelled on drag + ref-rechecked + snap-preserving, manual-scroll pill + 6s resume, tap-to-seek, edge fades (MaskedView iOS / native fadingEdgeLength Android) + kill switch) |

## `src/features/miniplayer` — 3 files, 713 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/miniplayer/constants.ts` | 18 | Import-free layout-metrics leaf (tab-bar offset, card height, list bottom padding) shared by the card + every tab list |
| `src/features/miniplayer/hooks/useMiniplayerSwipe.ts` | 378 | UI-thread text-block swipe (next/previous; text-only follow + commit choreography, marquee pause, haptics) † |
| `src/features/miniplayer/screens/MiniplayerScreen.tsx` | 317 | Persistent mini player (artwork crossfade + extracted-color background, marquee title/artist, toggle, playlist shortcut, swipe prev/next; progress bar owns its own position/duration subscription; geometry from `constants.ts`) |

## `src/features/playback` — 92 files, 18,444 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/playback/index.ts` | 6 | Barrel re-exporting api/components/hooks/services/store/types |
| `src/features/playback/types/index.ts` | 211 | `Song`, `PlaylistTrack` (pending `jobId` marker — names no live job), `PlaySongDto`, `PlayResponseDto`, `PlaybackTrack`, correction DTOs + `CorrectionResult`, store-state types (`QueueType` incl. `"list"`, `listMeta`) |
| `src/features/playback/utils/playbackHelpers.ts` | 47 | `createPlaybackTrack()` (verbatim `streamUrl` + playback-token headers, throws on empty URL; optional mediaId override for unique manual ids) |
| `src/features/playback/utils/playbackHelpers.test.ts` | 58 | `node:test` (3): default song-id mediaId, manual override, missing-id/URL throws |
| `src/features/playback/utils/streamHelpers.ts` | 235 | Pure playability predicates (`hasUsableStreamUrl`, pending-marker detection, partition, header builder, insert positions, ready fallback) + tap-target/tail-collection planners + manual media-id format (mint/parse/queued membership, song-id tap resume) |
| `src/features/playback/utils/streamHelpers.test.ts` | 368 | `node:test` (25): playability/pending/partition/headers/positions/fallback/tap-targets/tail/manual-ids/queued-membership |
| `src/features/playback/utils/queueDrawerHelpers.ts` | 244 | Pure drawer helpers: row identity/occurrence/keys, one-pass `buildUpcomingRowModels()` (Up next / manual / radio headers), `hasSameQueueDisplaySequence()`, live-queue lookup, list readiness, adding-more footer (radio + list-resolving/inserting modes) |
| `src/features/playback/utils/queueDrawerHelpers.test.ts` | 473 | `node:test` (33): id fallbacks, occurrences, keys, head shifts, live lookup, footer (radio + list resolving/inserting only), row-model equivalence, sequence compare, readiness |
| `src/features/playback/utils/queueSnapshotCache.ts` | 70 | Module cache of the last-known native queue snapshot (drawer first-paint seed; cleared on session end) + warm-index resolve + neighbor helpers |
| `src/features/playback/utils/queueSnapshotCache.test.ts` | 100 | `node:test` (6): seed round-trip, overwrite, session-end clear, warm index, neighbors |
| `src/features/playback/utils/resolvePayload.ts` | 91 | `buildResolvePayload()` + `isSoftTrackMatch()` radio payload builder † |
| `src/features/playback/utils/resolvePayload.test.ts` | 140 | `node:test` (7): radio payload branches † |
| `src/features/playback/utils/correctionResult.ts` | 60 | Pure `mapCorrectionResult()` status/body → `CorrectionResult` |
| `src/features/playback/utils/correctionResult.test.ts` | 85 | `node:test` (9): unchanged/job/invalid/notFound/conflict + fallbacks + unexpected statuses |
| `src/features/playback/utils/extractYoutubeId.ts` | 84 | Pure YouTube/YT-Music URL → 11-char video id (strict hosts, never throws) |
| `src/features/playback/utils/extractYoutubeId.test.ts` | 91 | `node:test` (38): accepted shapes table, rejection table, never-throws |
| `src/features/playback/utils/correctionCaches.ts` | 34 | `invalidateFixedSongCaches()` narrow query-key invalidation (injected client; incl. lyrics keys — corrections re-match lyrics) |
| `src/features/playback/utils/correctionCaches.test.ts` | 29 | `node:test` (1): exact invalidated key prefixes |
| `src/features/playback/utils/skipAvailability.ts` | 92 | Pure skip next/previous rules (real next, repeat modes incl. wrap-needs-tail, radio refill, list refill) |
| `src/features/playback/utils/skipAvailability.test.ts` | 213 | `node:test` (16): mid-queue, end+repeat variants, wrap needs a tail, radio states, list states, empty, null active |
| `src/features/playback/utils/playerGradient.ts` | 338 | Palette→wash/gradient/tint derivation (vivid accent `controlTintFor`: s≥0.75, l≈0.6, grey→white, 3:1 guard against the mid-bright `#8c8c8c` worst case) |
| `src/features/playback/utils/playerGradient.test.ts` | 462 | `node:test`: derived-wash/tint sweeps + vivid-accent cases (exact pins, grey-neutral, guard) |
| `src/features/playback/utils/cacheSize.ts` | 51 | Pure cache-size rules: picker options (200 MB default–2 GB), stored-value parsing (missing/invalid → default), labels |
| `src/features/playback/utils/cacheSize.test.ts` | 66 | `node:test` (7): option round-trips, missing/malformed/off-list → default, whitespace, labels |
| `src/features/playback/utils/seekHold.ts` | 18 | Pure post-release seek-hold release rule (1.5s tolerance / 1500ms timeout) |
| `src/features/playback/utils/seekHold.test.ts` | 61 | `node:test` (4): within tolerance, pre-seek poll holds, timeout releases, null target |
| `src/features/playback/utils/playOrder.ts` | 654 | Pure app-owned shuffle planning (zero imports): start order, toggle on/off + tap-reshuffle plans rebuilt over all songs (pending included), move sequencing, live-queue pending-insert positions (before-current unfloored, after-current floor-first rank search, manual-current anchor, armed-radio cap), play-order ranks, drawer slot refill, manual-source rule, armed-radio tail pinning |
| `src/features/playback/utils/playOrder.test.ts` | 1155 | `node:test` (63): start/random/identity, toggle on/off incl. manuals + pending rules + single-song + manual-current, tap reshuffle, move planner incl. active shifts, shuffled-start arc, manual-copy slots, pending-insert positions (removed/manual/floor, before-current, manual anchor, floor-first search, radio cap), radio flag + tail pinning, ranks/slots/validation |
| `src/features/playback/utils/songArtworkUri.ts` | 20 | One artwork cache-key rule shared by player surfaces |
| `src/features/playback/utils/listQueue.ts` | 437 | Pure list-mode helpers (zero runtime imports): row → `/song/play` payload (songId/youtubeId/trackKey, remote externalId fallback, mix-never-externalId) + `planListTap()` (rebuild/skip-live/resolve-then-skip/unplayable) + resolve-window pick (`LIST_RESOLVE_WINDOW`/`PLAYLIST_RESOLVE_WINDOW`, failed/removed slide past) + radio-handoff decisions (arm/flip thresholds, remaining count, play-order seed, current-kind classify + repeat-block rule, songId/youtubeId/trackKey exclusions over resolved songs + all rows) |
| `src/features/playback/utils/listQueue.test.ts` | 625 | `node:test` (45): payload identity priority, mix-never-externalId, unplayable rows, duration/artwork/album edges, tap-plan branches, handoff thresholds/remaining/seed/exclusions, resolve-window picks, current-kind classify + repeat-block rule, row-wide exclusion coverage |
| `src/features/playback/api/index.ts` | 2 | Re-exports `playbackApi` resolver module |
| `src/features/playback/api/playback.api.ts` | 20 | Endpoints: `POST /song/play`, `GET /song/job/:id`, `POST /song/:id/correct` (status + data) |
| `src/features/playback/api/playbackApi.ts` | 102 | `resolveStream()`: ready-vs-job dispatch + payload validation + pre-request polling-generation capture + optional run-scoped `shouldAbort` into the poll; `correctSong()` typed correction wrapper |
| `src/features/playback/api/recommendParams.ts` | 29 | Pure `/recommend` query builder (`buildRecommendParams`: defaulted limit + seed only when set) |
| `src/features/playback/api/recommendParams.test.ts` | 59 | `node:test` (3): limit default/passthrough, seed sent-only-when-set |
| `src/features/playback/api/recommendationApi.ts` | 76 | `getRecommendations(limit?, seedSongId?)` mapping + silent `[]` on error (query via `recommendParams`) |
| `src/features/playback/hooks/index.ts` | 2 | Re-exports `usePlayer`, `useSmartQueue` |
| `src/features/playback/hooks/usePlayer.ts` | 436 | Playback command center (composition): setup helpers (`ensureSetup` → `setupPlayer` in-flight dedupe — only the per-hook setup mutex was removed; `tryRebuild`/`ensureNativeQueue` remain, passed to useQueueActions), single-song `play()` (song tap inserts after active, kills session before tail trim (lock, rechecked), restarts anchored radio; resume retries radio + keeps the live manual copy's track; stale loads touch nothing; superseded ops set no error/toast/pending-job; single plays replace list queues too and cancel in-flight radio work on replacement), `stop()` session reset (clears queue snapshot cache + hides lyrics view + cancels list work + `cancelJobSession()` (polling + jobs), preserves shuffle setting); composes `useQueueActions` + `usePlaylistPlayback` + `useListPlayback` + `useTransport` (delegates `toggleShuffle` by active mode), returns the same command surface |
| `src/features/playback/hooks/usePlaylistPlayback.ts` | 702 | Playlist playback (split from `usePlayer`): on-demand `playPlaylist` (POST /song/play per pending track, resolve-ahead window in the background, pending-job pointer via `onJob`; shuffle-aware starts, delayed/nothing-ready mid-load shuffle apply; superseded starts set no error/toast/pending-job; replaces list queues; cancels in-flight radio work; rows recorded for handoff exclusions) + pipeline-joining `skipToPlaylistIndex` (identity taps + tap reshuffle, fresh setting read, window re-aimed per path) + app-owned `toggleShuffle` (move-only reorder via `playlistReorder`, empty-queue order republish, window re-aimed); owns production pending-track deps (incl. handoff re-checks on joinable/failure) |
| `src/features/playback/hooks/useListPlayback.ts` | 589 | List playback (albums/remote/mixes): `playList` (start-first resolve + fallbacks, windowed background resolves in current play order, delayed mid-load shuffle apply; superseded starts stay silent; cancels in-flight radio work; rows recorded for handoff exclusions) + pipeline-joining `skipToListIndex` (tap planner + tap reshuffle + window top-up) + `toggleListShuffle` (move-only reorder via the shared core + window top-up) |
| `src/features/playback/hooks/useQueueActions.ts` | 322 | Manual queue actions (split from `usePlayer`): `playNext`/`addToQueue` (ticket-ordered inserts under `queueLock`, unique manual mediaIds; `isCurrent` checks keep stopped actions silent at setup/insert/rebuild) + identity removals (`removeFromQueue`, `removeFromQueueBySongId`) |
| `src/features/playback/hooks/useTransport.ts` | 162 | Transport (split from `usePlayer`): pause/resume (dead-player recreate)/seek (immediate commit, boolean landed)/skips (next/previous/previous-item/index)/repeat toggle/sleep-timer sync |
| `src/features/playback/hooks/useProgressSyncAuth.ts` | 61 | Native progress-sync header auth (`setProgressSyncToken` + mount/foreground history-sync hook; no logout effect — session ends clear directly) |
| `src/features/playback/hooks/useSmartQueue.ts` | 26 | Transition listener + `loadRecommendations()` trigger |
| `src/features/playback/hooks/useListQueue.ts` | 21 | Continue-into-radio transition listener (mounted globally; headless service calls the same handler) |
| `src/features/playback/hooks/useQueueSnapshotPrewarm.ts` | 43 | Idle native read keeping the queue snapshot cache warm (mount + queue/active changes, coalesced) |
| `src/features/playback/hooks/useSkipNextState.ts` | 56 | Live next availability (queue/repeat/radio/list subscriptions, tick-free, optimistic default) |
| `src/features/playback/hooks/useSkipPreviousState.ts` | 47 | Live previous availability, recomputes on the published active index |
| `src/features/playback/hooks/useColorPrewarm.ts` | 101 | Idle artwork-color warm + snapshot write-through, store-index reconcile |
| `src/features/playback/screens/PlayerScreen.tsx` | 254 | Full player screen composition (memoized, shallow store select; info drawer opens dynamically sized; prewarms the queue snapshot; Share/Lyrics/Queue footer + shared-value artwork↔lyrics hero crossfade over a locked flex-1 hero whose measured height caps the artwork (8% upward lift bias), hardware-textured artwork layer; passes lyricsVisible + artworkUri to controls) |
| `src/features/playback/services/index.ts` | 46 | Service barrel (named exports, incl. playlist pending-track pipelines + window top-up + play-order setter/chain + song-tap trim + list cancel/reset) |
| `src/features/playback/services/jobResolver.ts` | 17 | `resolveJob()` abstraction over polling (passes expected generation + owner abort through) |
| `src/features/playback/services/jobCancellation.ts` | 21 | Shared `JobPollingCancelledError` + predicate (zero imports; re-exported by the poller) |
| `src/features/playback/services/playlistPendingService.ts` | 640 | Playlist pending-track runs: on-demand downloads (`resolveDownload` dep over `resolveStream({ songId })`, entries/downloads keyed by `songId`, threaded pre-poll `onJob` + run-scoped abort), per-entry owned pipelines (pending/resolving/inserting/ready/failed), windowed single background loop (next 5 unplayed in play order, one at a time, beyond-window stays pending), serialized live-derived inserts (manual-floor), injected effects (+ optional joinable/failure notifications), joinable runs, run invalidation; run `songIds` + `playOrder` + `rowIdentities`, `setPlaylistPlayOrder()`, `withPlaylistInsertChain()`, active-run top-up |
| `src/features/playback/services/playlistPendingService.test.ts` | 1372 | `node:test` (34): tap-join, double tap, no-duplicate-insert, failure+retry, replacement mid-resolve/mid-insert, order, joinability, sequential queue, tap-during-queue, failure-no-starve, chain stop, order options/setter, rank inserts, removed-song + manual-floor inserts, late-start inserts (both orders) + toggle-off, floor-first search (both orders), rank background, current-order re-pick, exclusion wait/stale/release, window width/advance/out-of-window tap/ready-skip/shuffle-redirect |
| `src/features/playback/services/playlistReorder.ts` | 266 | Shared move-only reorder core (split from `usePlayer`): generic `applyQueueReorder` + `syncQueuePlayOrderAfterDrawerMove` over a run adapter (queue-op lock + insert chain, active never touched, queue+index published together, track-sleep re-arm, empty-queue republish) with playlist wrappers (`applyPlaylistReorder`, `syncPlaylistPlayOrderAfterDrawerMove` + window re-aim) + live-queue classification |
| `src/features/playback/services/listQueueService.ts` | 913 | List-mode runs + windowed resolve-ahead: run registry/invalidation, single-song resolves (shared job-store jobs), owned resolve→insert pipelines (live-derived positions, tap joining), one serial resolve loop keeping the next `LIST_RESOLVE_WINDOW` unplayed songs resolved/resolving (topped up on transitions/taps/toggles/drawer/failures), list reorder/drawer-sync via the shared core + continue-into-radio handoff for lists and playlists (arm at ≤2 remaining, flip on the last song with repeat guard bypassed for radio currents + recount + seed guard, seeded fetch with track-map + every-row exclusions; re-checked on joinable publish and entry failure; playlist branch tops up the playlist window) |
| `src/features/playback/services/queueLock.ts` | 84 | Module singletons: queue-op lock + `withQueueLock`, manual ticket chain, manual media-id sequence (`nextManualMediaId`), play-op counter (`nextPlayOpId`/`currentPlayOpId`, shared by all `usePlayer` callers) |
| `src/features/playback/services/queueLock.test.ts` | 49 | `node:test` (3): bump monotonicity, cross-caller invalidation, stop invalidation |
| `src/features/playback/services/nativeSync.ts` | 273 | Shared native→store resync (`syncPlayerFromNative` + `syncTrackMetadata` + `resolveStoreStatus`); lazy store imports for headless use |
| `src/features/playback/services/nativeSync.test.ts` | 158 | `node:test` (8): `waitForNativeQueue` dead-player handling † |
| `src/features/playback/services/playerSetup.ts` | 139 | `buildPlayerConfig(maxSizeBytes)` (lazy, runtime server + persisted cache size) + shared-in-flight `setupPlayer()` (cache, notification, progressSync URL) + `recreatePlayer()` for server switch + dead-player recovery (restores the history-token header); cache-size selection only saves — it does not call `recreatePlayer()` |
| `src/features/playback/services/cacheSizeStorage.ts` | 37 | Per-device cache-size preference in AsyncStorage (`@sonic_cache_size_bytes`); invalid/unreadable → default; survives logout + server switch (selection only saves — no `recreatePlayer()`; callers handle server switching and dead-player recovery) |
| `src/features/playback/services/pollingResolver.ts` | 298 | `pollJobStatus()` backoff loop with busy/retryAfter handling + HTTP 429 wait (Retry-After honor, cancellable sleep, timeout-exempt) + generation-guarded `cancelAllJobPolling()` + paired `cancelJobSession()` session reset (incl. error/timeout paths) + expected-generation entry check + owner abort (cancellation error shared via `jobCancellation`) |
| `src/features/playback/services/rateLimit.ts` | 92 | Pure 429 parsing: status check, Retry-After exact/suffixed/case-insensitive header, seconds/HTTP-date values, body fallback |
| `src/features/playback/services/rateLimit.test.ts` | 181 | `node:test` (9): status detection, header variants, dates, arrays, body fallback, unparseable shapes |
| `src/features/playback/services/repeatManager.ts` | 44 | Off↔track repeat toggle; end-handlers are no-ops |
| `src/features/playback/services/smartQueueService.ts` | 795 | Radio pipeline: recommend → enrich → resolve → fill native queue (song-id dedup incl. manual picks); consistent radio-generation checks on every async path; session anchor seed on every fetch; shared stale-tail trim with live-queue map cleanup (song-tap entry); fire-and-forget window top-up; 7-ahead / 9-lookahead |
| `src/features/playback/services/songCorrectionService.ts` | 162 | `startAudioFix()`: background correction-job poll → per-copy in-place audio swap (mediaId/source preserved, manual copies matched by mapped song id; empty-queue fallback rebuilt from the corrected song with old mediaId/flags; store + active item + cache invalidation + toasts) with per-song double-submit guard |
| `src/features/playback/services/trackPlayerService.ts` | 93 | Headless `PlaybackService`: remote controls + background transition (radio + list handoff) + native resync |
| `src/features/playback/store/index.ts` | 4 | Re-exports the four playback stores |
| `src/features/playback/store/useJobStore.ts` | 77 | Job registry (`waiting/active/completed/failed`) + `clearJobs()` for session reset |
| `src/features/playback/store/usePlaybackStore.ts` | 221 | Core playback state + `trackMap` mirror (`queueType` incl. `"list"`, `listMeta`) |
| `src/features/playback/store/useSmartQueueStore.ts` | 133 | Smart-queue tracks + cancel/init/append state |
| `src/features/playback/store/useListQueueStore.ts` | 54 | List-mode waiting entries (statuses only; never dropped, no re-seed/trim) + `isActive` + reset |
| `src/features/playback/components/index.ts` | 1 | Re-exports `PlaybackSync` |
| `src/features/playback/components/FixSongDrawer.tsx` | 216 | "Wrong song?" correction form: back button to info drawer, keyboard-safe URL input, live ID validation, amber replace action, typed result handling |
| `src/features/playback/components/PlaybackSync.tsx` | 334 | Foreground native→store sync + generation-guarded error recovery + transition handling (smart radio + list handoff hooks) + foreground resync + `resetPlaybackRecovery()` |
| `src/features/playback/components/PlaybackLoadingIndicator.tsx` | 73 | Circular/job progress loading indicators † |
| `src/features/playback/components/PlayerArtwork.tsx` | 126 | Hero artwork sized min(width−56, 0.44H) aligned with the controls column and capped by the measured hero height (`maxSize` prop) so tight layouts shrink it instead of overflowing, with eased pause-scale timing (inner UI-thread view, loading counts as playing, shadow on static outer, Android HW texture) |
| `src/features/playback/components/PlayerBackground.tsx` | 129 | Crossfading gradient background (blurred artwork backdrop + readability overlay) † |
| `src/features/playback/components/BlurredBackdrop.tsx` | 75 | 32px blurred artwork @0.75 over the wash (hardware-textured layer, kill switch, onError unmount, instant under reduce motion) |
| `src/features/playback/components/PlayerControls.tsx` | 367 | Transport controls (marquee meta paused in lyrics mode with entering-only song fade, lyrics-mode artwork thumbnail, seek, play crossfade, availability-aware next, timing buttons, edge-aligned outer buttons, always-Repeat glyph; active state = accent + 2.25 stroke + selected) |
| `src/features/playback/components/PlayerHeader.tsx` | 66 | Player top bar (height = safe-area inset + 56 row; timing back + more buttons with labels) |
| `src/features/playback/components/PlayerQueueDrawer.tsx` | 411 | Queue drawer: snapshot-seeded first paint, readiness-gated list/skeleton crossfade, one-pass row models, no-op refetch skip, stable tap/remove handlers (+ list/playlist window top-up on removal), live-queue song-identity actions, safe-area footer; playlist+list shuffle-only footer (absent for radio/manual; sleep timer opens from `PlayerControls`); `#0a0a0a` surfaces; drawer taps mirror via both mode syncs |
| `src/features/playback/components/PlayerQueueFooter.tsx` | 16 | Queue drawer footer † |
| `src/features/playback/components/PlayerQueueHeader.tsx` | 40 | Queue drawer now-playing header row |
| `src/features/playback/components/PlayerQueueItem.tsx` | 256 | Queue row (`RNTPQueueItem`): model props + section label + render-field memo comparator; list-size artwork + recyclingKey, timing pressable; exact-identity active highlight when tracked (song fallbacks only when untracked) |
| `src/features/playback/components/PlayerSeek.tsx` | 183 | Seek slider (crisp-white track/thumb, −14 edge-compensated, tabular-nums timestamps at column edges, post-release hold vs the 1s poll keyed to the current song, failed seeks install no hold) + time labels |
| `src/features/playback/components/SleepTimerDrawer.tsx` | 164 | Sleep-timer options drawer † |
| `src/features/playback/components/SongInfoDrawer.tsx` | 122 | Compact song header + menu-pattern action rows (icon + title + chevron), no scroll |
## `src/features/processing` — 2 files, 55 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/processing/hooks/useJobProgress.ts` | 28 | Per-job fake-progress ticker (500ms) for the player loading indicator |
| `src/features/processing/utils/progress.ts` | 27 | Time-based `getFakeProgress()` for `useJobProgress` |

## `src/features/profile` — 1 file, 88 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/profile/screens/ProfileScreen.tsx` | 114 | Account: initial avatar + name + email + confirmed Sign out (pending-locked dialog; token-removal failure shown in-dialog with retry) |

## `src/features/search` — 31 files, 2,232 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/search/index.ts` | 4 | Barrel (types, screen, search/history hooks) |
| `src/features/search/types/index.ts` | 61 | `CleanedSearchResult` (source + `deezer`) + raw iTunes shapes (`ItunesAlbumResult`, `ItunesArtistResult` with optional metadata, 3-entity `SearchEntity`) |
| `src/features/search/api/itunes.api.ts` | 89 | `searchItunes()` + `searchItunesAlbums()` (entity=album, collection-only) + `searchItunesArtists()` (entity=musicArtist, artist-only) + result cleaning |
| `src/features/search/api/ytmSearch.api.ts` | 20 | `searchYtm()` (`GET /search`, limit 15) + `mapYtmResult` re-export |
| `src/features/search/api/deezerSearch.api.ts` | 27 | `searchDeezerArtists()` (`/search/artist`, limit 20) + `mapDeezerArtistSearchResult` re-export |
| `src/features/search/store/searchPrefsStore.ts` | 142 | Zustand mixed recents (songs/albums/artists, `(type, id)` + artist-provider identity via `utils/recents.ts`) + YTM-toggle cache: once-per-slice AsyncStorage hydration (user-write-wins, failed-read retry), sync writes + persist; `clearRecent` clears memory first, then storage |
| `src/features/search/utils/itunesHelpers.ts` | 48 | `formatDuration()`, `upgradeArtwork()`, `extractYear()`, pure `mapItunesAlbumResult()` + `mapItunesArtistResult()` |
| `src/features/search/utils/itunesHelpers.test.ts` | 131 | `node:test` (7): album full/missing/year/names + artist full/missing genre+artwork/missing name |
| `src/features/search/utils/activeQuery.ts` | 10 | `getActiveQuery()` live-input gate for the debounced query |
| `src/features/search/utils/activeQuery.test.ts` | 29 | `node:test` (3): debounce passthrough, cleared/whitespace input |
| `src/features/search/utils/artwork.ts` | 27 | `getListArtworkUrl()` list-size (192px) YTM/iTunes rewrites |
| `src/features/search/utils/artwork.test.ts` | 60 | `node:test` (6): YTM/iTunes rewrites, small-size + other-URL passthrough, empty |
| `src/features/search/utils/deezerHelpers.ts` | 32 | `DeezerArtistSearchItem` type + pure Deezer → row mapper (portrait preference chain) |
| `src/features/search/utils/deezerHelpers.test.ts` | 75 | `node:test` (4): full item, portrait fallback chain, missing pictures, missing name |
| `src/features/search/utils/hydration.ts` | 51 | Pure hydration ordering: stored-vs-user-write precedence, failed reads stay retryable |
| `src/features/search/utils/hydration.test.ts` | 110 | `node:test` (9): apply/missing/write ordering/failure passthrough/retry |
| `src/features/search/utils/recents.ts` | 80 | Pure mixed-recents rules (`effectiveRecentType`, `effectiveRecentSource`, `recentItemKey` (artists carry provider), `addRecentItem` cap 20, `removeRecentEntry`; legacy typeless→song, sourceless→iTunes) |
| `src/features/search/utils/recents.test.ts` | 199 | `node:test` (18): type/source defaults, keys (incl. artist provider), dedupe/move-front, cross-type + cross-provider id coexistence, cap, typed/provider-scoped/untyped removal |
| `src/features/search/utils/playPayload.ts` | 67 | `durationToSeconds()` + `buildPlayPayload()` search-row → play payload |
| `src/features/search/utils/playPayload.test.ts` | 139 | `node:test` (11): duration sources/parsing, iTunes vs ytm variants, album/duration |
| `src/features/search/utils/searchWithFallback.ts` | 39 | `searchWithFallback()` primary→fallback search with abort passthrough |
| `src/features/search/utils/searchWithFallback.test.ts` | 148 | `node:test` (7): passthrough/empty/error/abort/fallback-failure cases |
| `src/features/search/utils/ytmHelpers.ts` | 34 | `YtmSearchItem` type + pure `/search` → row mapper |
| `src/features/search/utils/ytmHelpers.test.ts` | 64 | `node:test` (2): full item, null degradation |
| `src/features/search/hooks/useRecentSongs.ts` | 25 | Recents selector over the prefs store (persistence owned by `store/searchPrefsStore.ts`) |
| `src/features/search/hooks/useSearchHistory.ts` | 61 | AsyncStorage query history (max 10) |
| `src/features/search/hooks/useSearchQuery.ts` | 56 | Debounced (300ms) search query (entity-first keys; songs iTunes + YTM fallback / forced-YTM, albums iTunes-only, artists Deezer→iTunes fallback; live-input active query) |
| `src/features/search/hooks/useYtmSearchEnabled.ts` | 20 | YTM-toggle selector over the prefs store (stable memoized return) |
| `src/features/search/screens/SearchScreen.tsx` | 380 | Single search screen (title + HeaderMenu header, inline input with no auto-focus + transparent Android underline + amber selection, entity + Songs-only source chips on focus or while typing (`keyboardDidHide` blurs the input + clears focus), song/album/artist results + mixed recents rendered by type with stable row callbacks, album taps open the remote collection + store a recent, Deezer artist taps resolve-by-name on the Artist page + store a recent, shared miniplayer-clearing list inset, recents blank until hydrated, skeleton loading, artwork prefetch; mount hydrate + focus-only hydration retry, focus-only Android-back clears the query, blur dismisses the keyboard) |
| `src/features/search/components/SearchSourceChips.tsx` | 110 | Memoized Songs/Albums/Artists entity chips + iTunes/YouTube Music source row (Songs only; className pills: amber-400/black selected, #282828/grey unselected; opacity-only press feedback, radio a11y) over the YTM-toggle selector |
| `src/features/search/components/SearchResultsSkeleton.tsx` | 55 | Memoized static 8-row loading skeleton (64px rows, no animation) for empty search results |
| `src/features/search/components/AlbumListCard.tsx` | 112 | Memoized 64px album row (48px artwork + Disc3 fallback, `Album • artist • year` subtitle, ripple press; optional ghost-X `onRemove` for Recents; no gestures/queue/drawer) |
| `src/features/search/components/ArtistListCard.tsx` | 111 | Memoized 64px artist row (circular avatar + User fallback, `Artist • genre` subtitle; ripple press opens the Artist page; optional ghost-X `onRemove` for Recents; no gestures/queue/drawer) |

## `src/features/server` — 40 files, 13,340 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/server/index.ts` | 209 | Barrel (screens, hooks, store, validation, setup API + key registries, admin storage API/hook/screen/reset, admin songs API/hook/screen/invalidation, admin users API/hook/screen, storage-mode helpers, config/storage/switch/session-generation utils, setup navigation decisions + auth-init gate + completion plan + link-target consume) |
| `src/features/server/api/serverValidation.ts` | 244 | `checkServerConnection()`: unauthenticated `GET /health` probe (Sonic identity + `setupRequired` routing only with a healthy db, `db` ok/down/unconfigured incl. the setupRequired+unconfigured Termux-installer branch, informational `features.storage` incl. `local`, `storageModes` capabilities defaulting to R2-only), 15s timeout, inline failure codes |
| `src/features/server/api/serverValidation.test.ts` | 406 | `node:test` (22): /health routing (ready/setup/down/Termux-unconfigured/invalid), Local + storageModes, R2-only default, malformed/non-Sonic, network/timeout, no-auth probe |
| `src/features/server/api/setupApi.ts` | 702 | Setup API: `GET /setup/status` (modes), `POST /setup/config` (`X-Setup-Token`, plain fetch), mode/storage/playback/API-key registries, per-mode required keys, patch builder, secret redaction, mode-verifying readiness poll, current-storage probe |
| `src/features/server/api/setupApi.test.ts` | 767 | `node:test` (39): token validation, headers/payload, modes, locked/configured fields, worker URL, restart polling + mode verification, redaction, current storage |
| `src/features/server/api/adminSongsApi.ts` | 643 | Admin songs API: `GET /admin/songs` + `DELETE /admin/songs/:id` (injected Bearer client), entry/list/delete parsers, file-size + last-played + title/subtitle display helpers, local search/sort (size/time/id tie-breakers, no mutation), local delete update with clamped totals, narrow cache invalidation, axios-compatible error mapping |
| `src/features/server/api/adminSongsApi.test.ts` | 806 | `node:test` (37): entry/list/delete parsing, file sizes, last-played dates, display text, search, both sorts with tie-breakers + non-mutation, totals after delete, GET/DELETE mapping + timeouts + encoding, both cache invalidations |
| `src/features/server/api/adminStorageApi.ts` | 593 | Admin storage API: `GET`/`POST /admin/storage` (injected Bearer client), admin visibility, mode label, required-fields wrapper (`playbackSecretRequired`), patch builder, dirty check, parsers, unknown-result retry planner, axios-compatible error mapping + secret redaction |
| `src/features/server/api/adminStorageApi.test.ts` | 773 | `node:test` (44): admin visibility, labels, key registry, required fields (first-time r2, configured-kept, locked, forced secret), patch building, dirty check, parsers, GET/POST mapping + redaction, unknown-retry plans, refresh network-error classification |
| `src/features/server/api/adminUsersApi.ts` | 403 | Admin users API: `GET /admin/users` + `POST /admin/users/:id/<action>` (injected Bearer client), entry/list/message parsers, per-action fallback messages, Pending/Members filters + pending count, axios-compatible error mapping |
| `src/features/server/api/adminUsersApi.test.ts` | 428 | `node:test` (21): entry/list/message parsing, fallback messages, filters + partition + count, GET/POST mapping + timeouts + encoding, 403 copy |
| `src/features/server/components/AdminSettingsBounce.tsx` | 27 | Non-admin bounce for admin route guards: pops back to the Settings entry already in the stack (replace only when nothing to pop to), so no duplicate Settings is stacked |
| `src/features/server/components/SecretInput.tsx` | 91 | Labeled credential field, masked by default with visibility toggle; theme muted placeholder |
| `src/features/server/components/SetupTokenStep.tsx` | 97 | Wizard step 1: setup-token explainer + secure input + validate CTA |
| `src/features/server/components/SetupStorageStep.tsx` | 306 | Wizard step 2: mode selector (advertised modes only) + R2 fields or local explainer + Termux data-loss warning + no-migration warning + continue CTA; optional admin props (hidden submit, copy overrides) with wizard-identical defaults |
| `src/features/server/components/SetupPlaybackStep.tsx` | 141 | Wizard step 3: worker stream URL + playback secret (locked/configured variants, worker-match note) + continue CTA; optional admin props (hidden submit, copy overrides) with wizard-identical defaults |
| `src/features/server/components/SetupApiKeysStep.tsx` | 102 | Wizard step 4: YouTube key (`go`+submit; locked/configured variants) + save CTA |
| `src/features/server/components/SetupFinishStep.tsx` | 112 | Wizard step 5: one-shot save/poll progress, retry + back-to-edit on failure |
| `src/features/server/components/SetupField.tsx` | 97 | Shared wizard field idioms: plain text field (theme muted placeholder), environment-managed note, keep-saved-value note |
| `src/features/server/hooks/useServerSetup.ts` | 152 | Setup form state + validate → check → atomic commit connect flow (every Continue re-validates via /health; Login review mode prefills current with Continue/Connect CTA; ServerGuard owns wizard/first-launch routing, hook owns same-URL ready follow-ups; attempt/mounted guards; success toasts) |
| `src/features/server/hooks/useServerSwitch.ts` | 148 | Switch form state + validate → confirm → shared `performServerSwitch()` (unconfigured targets blocked with inline guidance) |
| `src/features/server/hooks/useSetupWizard.ts` | 580 | Wizard state machine: token → storage (mode + R2/local) → playback (R2 only) → API key → finish; mode preselect from current storage, local patch + mode-verified poll, local-only step validation, one-shot save + saved-patch-aware retry, memory-only secrets, stale-async guards, poll cancellation; validates the kept session on completion (home/admin-signup with memory-only token); `beforeRemove` releases `setupPending` on abandon |
| `src/features/server/hooks/useAdminSongs.ts` | 263 | Admin songs state: mount + pull-to-refresh load (memory-only list, failures clear it), local search/sort, one-at-a-time confirmed deletes with row progress and repeat-tap guards, refresh blocked during delete, local totals update + narrow cache invalidation on success, invalidate + reload on unknown results, leaving always allowed |
| `src/features/server/hooks/useAdminStorage.ts` | 605 | Admin storage state machine: load + mode/R2/playback form (wizard validation) → inline confirm → POST → same-server playback reset (session kept) → 3s wait → mode-verified /health poll → 10s worker wait → success + back to Settings; busy-only Back block (dead sessions exempt), repeat-tap guards, unknown-POST reset + server check + resubmit, poll-timeout check-again, memory-only secrets, stale-async guards |
| `src/features/server/hooks/useAdminUsers.ts` | 275 | Admin users state: mount + pull-to-refresh load (memory-only list, failures clear it), Pending/Members tabs, immediate approve + confirmed reject/role actions one at a time with repeat-tap guards, refetch after every action incl. failures, inline feedback, 403 → admin-required state + quiet user refresh, leaving always allowed |
| `src/features/server/screens/ServerManagementScreen.tsx` | 262 | In-app server switching screen: current server ("Configured" label), prefilled edit, validate → confirm, inline states; theme muted placeholder; stack back to Settings; hardware back cancels a pending switch confirmation first (borderless popover current-server card, plain row icon) |
| `src/features/server/screens/ServerSetupScreen.tsx` | 177 | "Connect your server" screen (Sonic dark/amber idiom); green verified check + Continue/Connect CTA + dynamic keyboard padding/scroll wiring; theme muted placeholder |
| `src/features/server/screens/SetupWizardScreen.tsx` | 166 | Wizard shell: back button, mode-aware step progress (playback hidden in local mode), per-step content wiring |
| `src/features/server/screens/AdminSongsScreen.tsx` | 359 | Admin songs screen: storage header with totals, local search + shared `SectionTabs` sort toggle, delete feedback, FlatList rows (artwork, title/artists, size + last played, guarded delete with row progress, handled taps with keyboard open) with pull-to-refresh and safe-area end clearance, delete confirm dialog |
| `src/features/server/screens/AdminStorageScreen.tsx` | 388 | Admin storage screen: current-mode card, reused wizard storage + playback steps (submit hidden, admin copy), Save (dirty-gated), inline confirm, busy status, unknown-resubmit + poll check-again cards with leave paths, safe-area end clearance |
| `src/features/server/screens/AdminUsersScreen.tsx` | 386 | Admin users screen: Pending/Members `SectionTabs` (counts only when > 0, never disabled), action feedback, FlatList rows (name/email, admin badge, guarded approve/reject/role actions with row progress, handled taps with keyboard open) with pull-to-refresh and safe-area end clearance, confirm dialogs |
| `src/features/server/store/serverStore.ts` | 161 | `useServerStore`: loading/unconfigured/configured, boot load, no stored URL → unconfigured (storage-failure safe), first-time stale-token clear, `setApiServerUrl` apply; atomic `setServer` commits `setupPending` + `setupRequestId` for guard routing (and retires the pending admin token); idempotent `markSetupPending()` for boot discovery |
| `src/features/server/utils/serverConfig.ts` | 113 | Pure URL normalize/validate, localhost check |
| `src/features/server/utils/serverConfig.test.ts` | 174 | `node:test` (19): URL normalization/validation edge cases + localhost detection |
| `src/features/server/utils/serverStorage.ts` | 45 | AsyncStorage `@sonic_server_url` get/set/clear; reads throw on storage failure (missing ≠ unreadable) |
| `src/features/server/utils/serverSwitch.ts` | 88 | Shared `performServerSwitch()`: session invalidate + atomic session reset (incl. playlist-run + list-work cancel + shared `cancelJobSession()`; recents cleared by AuthGuard on unauthenticated, after step-5 `resetAuth()`) → `setServer` (setup-flag plumb-through) → player recreate |
| `src/features/server/utils/setupNavigation.ts` | 418 | Pure guard/connect/completion decisions (single owner per redirect, one-shot commit routing, AuthGuard setup yield, review-aware connect follow-ups, idle-only auth-init gate, stale-attempt guard, wizard-completion landing, pending deep-link target landing + `consumePendingTarget`); shared by `_layout` guards, `useServerSetup`, `useSetupWizard`, and tests |
| `src/features/server/utils/setupNavigation.test.ts` | 1472 | `node:test` (51): wizard-over-login, unmount-proof commits, login-once, loading silence, no competing redirects, pending yield, retryable failures, superseded attempts, review re-commit routing, boot discovery, completion landing, abandon routing, init-once gate, startup sequences, setup-completion plan + guard silence on create-admin, deep-link target survival (§13) |
| `src/features/server/utils/sessionGeneration.ts` | 53 | Dependency-free session generation: `getSessionGeneration()` / `invalidateSession()` for refresh guards + `onSessionInvalidated()` settle hook |
| `src/features/server/utils/adminStorageReset.ts` | 53 | `resetPlaybackForStorageChange()`: same-server playback/data reset (mirrors the playback half of `performServerSwitch`, incl. list-work cancel) while keeping tokens, auth state, and server URL |

## `src/features/settings` — 5 files, 548 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/settings/index.ts` | 6 | Barrel (screen + row component) |
| `src/features/settings/components/SettingsRow.tsx` | 96 | Row inside a section card (no own border/divider/tile): plain 20px icon, label, description, optional count badge, chevron (optional; static when no `onPress`) |
| `src/features/settings/components/SettingsSection.tsx` | 26 | Labelled group card (small section label above one borderless popover card; spacing only, no dividers) |
| `src/features/settings/components/CacheSizePicker.tsx` | 63 | Bottom-sheet cache-size options (200 MB–2 GB, check on saved size) |
| `src/features/settings/screens/SettingsScreen.tsx` | 296 | Settings hub: Playback (save-only Cache size picker + Clear cache), Server, admin-only Storage/Manage Songs/Users (pending badge), About (Meet the dev + app version); focus refreshes the user quietly + reloads the badge; stack back (`router.back()`) to the opening tab; cache picker gated on preference hydration, Clear cache waits for native idle+empty before requesting deletion |

## `src/features/song` — 4 files, 619 lines

| File | Lines | Responsibility |
|------|------:|----------------|
| `src/features/song/screens/SongDeepLinkRouteScreen.tsx` | 284 | `/song/[id]` resolver: per-source ID validation, iTunes lookup vs YTM search-match paths, play + home-first `/player` push; attempt lifecycle (abort/generation) + focus re-entry resolves reopened/same links |
| `src/features/song/utils/shareSong.ts` | 38 | `shareSong()` link-only native share with external-id link (`SHARE_LINK_BASE`, `source=`, preview-only `&it=` when both ids known; via `shareLinkOnly()`) |
| `src/features/song/utils/shareLink.ts` | 107 | Pure song share-link builders: per-source validation, URL builder (preview-only `&it=` on ytm links), external-identity picker carrying `itunesId` when both ids are valid (`SHARE_LINK_BASE` now imported from `src/lib/`) |
| `src/features/song/utils/shareLink.test.ts` | 190 | `node:test` (15): id validation, URL building/encoding incl. `&it=` shapes, identity picking incl. `itunesId` carry/omit |

---

Regenerate with `find src -type f | sort | xargs wc -l` after any approved structural change,
and update the baseline commit hash at the top.




