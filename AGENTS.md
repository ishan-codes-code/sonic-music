# Sonic Music — Agent Guide

> Read this file before modifying anything. It is the entry point for AI-assisted development.
> Docs: overview `README.md` · architecture `docs/ARCHITECTURE.md` + `docs/FILE_INVENTORY.md` ·
> audit `docs/ARCHITECTURE_AUDIT.md` · self-host status `docs/SELF_HOST_IMPACT.md` ·
> protocol `docs/TASK_PROTOCOL.md` · contracts `docs/contracts/` (index: `docs/contracts/README.md`) ·
> decisions `docs/decisions/` (index: `docs/decisions/README.md`) · skills `docs/skills/` ·
> tooling `docs/TOOLING.md`.

## What this is

Expo + React Native self-hosted music streaming client. The backend URL is a runtime setting: stored
on-device (AsyncStorage `@sonic_server_url`, owned by `src/features/server/`), validated via
unauthenticated `GET /health`, and switchable from Settings. There is no build-time server URL
(the `EXPO_PUBLIC_API_URL`/`EXPO_PUBLIC_MEDIA_URL` seed was removed 2026-12-20): first launch goes
to server setup with an empty field, and media always follows the active server.
File-based routing (expo-router), one Axios client, Zustand for client state, React Query for server cache, `@rntp/player` v5 for native audio.

## Stack (verified in package.json / app.json)

- `expo ~54.0.33`, `react 19.1.0`, `react-native 0.81.5`, `expo-router ~6.0.23`
- `@rntp/player 5.13.0`, `axios`, `zustand`, `@tanstack/react-query`, `nativewind`, `tailwindcss`
- Requires a development build (`expo-dev-client`). Expo Go will not work (native player + other native modules).
- No `android/` or `ios/` folders (managed prebuild). EAS profiles build APKs (`eas.json`).

## Entry points

- `src/app/_layout.tsx` — `RootLayout`: providers, `VersionGuard` → `ServerGuard` → `AuthGuard` → `Stack`. `ServerGuard` loads the stored server URL, runs `setupPlayer()` once the server is known, and routes unconfigured installs to server setup; `TrackPlayer.registerBackgroundEventHandler` is registered at module scope.
- `src/app/index.tsx` — redirects to `/login`; the guards decide the real destination.
- `src/app/(auth)/` — login, signup, create-admin, server-setup, setup-wizard. `src/app/(tabs)/` — home, search, library + hidden collections/[id], song/[id], p/[id]. `src/app/settings/` — settings hub, account (profile), server management. `src/app/admin-*.tsx` — admin-guarded screens.
- `src/app/player.tsx` — full-screen modal player. `src/app/notification.click.tsx` — notification tap bounce to `/player`.

## Must-read before changing an area

- Auth/networking: `src/api/apiClient.ts`, `src/features/auth/store/authStore.ts`, `src/features/auth/utils/tokenManager.ts`, `src/features/auth/utils/tokenStorage.ts`
- Playback: `src/features/playback/services/playerSetup.ts`, `src/features/playback/hooks/usePlayer.ts`, `src/features/playback/components/PlaybackSync.tsx`, `src/features/playback/services/trackPlayerService.ts`, `src/features/playback/utils/playbackHelpers.ts`, `src/features/playback/services/smartQueueService.ts`
- Data cache: `src/app/_layout.tsx` (QueryClient), `src/features/library/hooks/useLibrary.ts`, `src/features/collections/hooks/useCollection.ts`
- Server/self-host: `src/features/server/store/serverStore.ts`, `src/features/server/utils/serverConfig.ts`, `src/features/server/utils/serverSwitch.ts`, `src/features/server/hooks/useServerSwitch.ts`, `src/features/server/api/serverValidation.ts`, `src/features/server/api/setupApi.ts`

## Hard rules

1. Do NOT convert lazy `await import()` of `authStore` / `usePlaybackStore` / `useProgressSyncAuth` in `apiClient.ts`, `tokenManager.ts`, `trackPlayerService.ts` to static imports. They exist to avoid cycles and background-thread breakage.
2. Do NOT bake a server URL at module scope and do NOT add hardcoded hosts. The runtime server module (`src/features/server/utils/serverConfig.ts` + `serverStore.ts`) is the single source of truth; `apiClient`'s `BASE_URL` / `MEDIA_URL` are live bindings updated via `setApiServerUrl()` — read them at call time inside functions, never capture them at import time (see `docs/SELF_HOST_IMPACT.md`).
3. Do NOT trust React Query cache across logout or server change. Any session reset must clear `queryClient`, native queue, `trackMap`, `useJobStore`, `useSmartQueueStore`, polling, and progress-sync state together.
4. Do NOT edit only one side of a duplicated pair: foreground `PlaybackSync` + background `trackPlayerService` both handle `MediaItemTransition`; `apiClient` 401-refresh + `tokenManager.ensureFreshToken()` both refresh tokens.
5. Do NOT build on dead code: `findAddToQueueInsertIndex`, `extendQueue`, `syncQueueTokens`, `RepeatManager.handlePlaybackEnd`, `SocialAuthButtons` (no handlers, unused).
6. Keep routes thin. Business logic lives in `src/features/`, shared UI in `src/components/`, theme in `src/lib/`.
7. Verify with the repo's own flows: boot gate (`VersionGuard` + `AuthGuard`), login → feed → play → queue → playlist → logout. Pure-helper `node:test` suites live beside the modules they pin (see Testing philosophy).

## Architecture lock

The structure in `docs/ARCHITECTURE.md` is the architectural baseline (its head records the baseline
commit and stats). These rules are non-negotiable:

1. The existing folder structure is the project's architectural baseline.
2. Agents must preserve the existing feature-based organization.
3. Do not create new top-level architectural directories without explicit justification and approval.
4. Do not move or rename existing files simply to improve aesthetics.
5. Place new files inside the appropriate existing feature or shared directory.
6. Preserve existing module responsibilities and feature boundaries (`docs/ARCHITECTURE.md` §5).
7. Any necessary architectural deviation must be explained before implementation and documented.
8. Update the architecture reference whenever an approved structural change occurs (tree + stats in
   `docs/ARCHITECTURE.md`, rows in `docs/FILE_INVENTORY.md`, new baseline commit hash).

## File size and maintainability

- Avoid excessively large source files. Do not accumulate unrelated responsibilities in one file.
- Follow existing conventions for separating components, hooks, services, utilities and types.
- Prefer focused modules with clear responsibilities.
- Before substantially increasing a file's size, consider whether its responsibilities should be separated.
- Do not split files artificially just to satisfy a line limit.
- Do not perform large-scale file splitting without approval.
- Use the baseline counts in `docs/FILE_INVENTORY.md` to detect unusual growth. Current largest
  (non-test): `smartQueueService.ts` (795), `setupApi.ts` (702), `adminSongsApi.ts` (643),
  `playOrder.ts` (636). Growth beyond ~20% in any file should prompt a baseline refresh.

## Task execution protocol

Follow `docs/TASK_PROTOCOL.md` on every task. The short version:

- Before: understand the task, read the docs for the touched area (map below), inspect the files
  and their dependencies, state the scope, and explain substantial changes before making them.
- During: focused changes only, preserve functionality, follow naming/typing/architecture conventions,
  never invent API contracts or backend behavior, ask when ambiguous.
- After: review the full diff, run lightweight verification, report modified files + decisions +
  what could not be verified. Never claim manual verification that did not happen.

## Testing philosophy

Lightweight only. Pure-helper suites exist (`node:test`, beside the module under test, compiled via
`tsconfig.test.json`); there is no app-level/e2e suite and we are not building one now.

- Routine checks: `npx tsc --noEmit` (clean baseline), the node suites
  (`npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build`, then
  `NODE_PATH=<repo>/node_modules node --test /tmp/sonic-test-build/.../*.test.js`), and
  `npx expo lint` (red baseline: 26 errors, 105 warnings — see `docs/TOOLING.md`). `npm run lint`
  is valid again (broken pre-hooks removed 2026-12-20).
- Do not add test infrastructure, extensive tests, or CI unless explicitly requested.
- Manual verification is done separately by the project owner.

## Documentation map

| Before you… | Read |
|-------------|------|
| Change structure (add/move/rename) | `docs/ARCHITECTURE.md` + `docs/FILE_INVENTORY.md` |
| Touch auth/network/playback/server code | `docs/ARCHITECTURE_AUDIT.md` + must-read list above |
| Integrate an API | The relevant `docs/contracts/` file |
| Make an architecture-level choice | `docs/decisions/` (check for an applicable ADR first) |
| Do self-host work | `docs/SELF_HOST_IMPACT.md` (status: runtime URL, switching, wizard implemented; QR entry outstanding) |
| Run dev commands | `docs/TOOLING.md` (several npm scripts are broken) |
| Repeat specialized work | `docs/skills/` (feature slice, API integration, playback queue) |

## Documentation maintenance

- Keep docs factual, concise and maintainable. Never invent endpoints, shapes, or line counts.
- Update the architecture reference + inventory when an approved structural change lands.
- Update contracts when an endpoint changes; update/retire ADRs when a decision changes.
- If a doc contradicts the source, the source wins — then fix the doc in the same task.

## Key gotchas

- Real audio URL is `song.streamUrl` + `playbackToken` header (both server-issued, per server). There is no `BASE_URL`-derived playback URL helper; stream URLs and playback tokens never carry across a server switch.
- `trackMap` mirrors full tracks because RNTP v5 strips custom props. Clearing the native queue without clearing `trackMap` resurrects stale songs.
- `getRecommendations()` returns `[]` on any error, so radio fails silently if `/recommend` is missing.
- The broken `docs:*` / `pre*` npm hooks (missing `scripts/generate-project-docs.js`) were removed 2026-12-20, so `npm start` / `npm run android|ios|web|lint` work directly again. `postinstall` runs `patch-package` with no `patches/` dir (exits 0, harmless noise). History: `docs/TOOLING.md`.
- `SocialAuthButtons` renders nothing functional. `validateLogin` (min 6) and `validateSignup` (min 8) disagree on password length.
