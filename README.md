# Sonic Music

Self-hosted music streaming client: an Expo / React Native app that talks to a
single user-configured Sonic backend at a time. The backend address is a
runtime setting on the device — not baked into the APK — so one generic build
can connect to any Sonic server. Audio plays through `@rntp/player` with
background and lock-screen controls; library, playlist, history, and
progress-sync state all live on the active server.

## Features

- **Auth** (`src/features/auth`): login/signup, SecureStore token storage,
  silent refresh on 401. Password rules differ per form today (login: min 6,
  signup: min 8).
- **Home & discovery** (`home`, `search`, `artist`): home feed sections,
  song/album/artist search (backend song search plus iTunes lookup), artist
  pages, recent searches.
- **Library** (`library`, `collections`): playlists with create/edit/delete,
  Favorites, publish/unpublish share links, shared-playlist preview with
  save-to-library, and collection (album/playlist) detail screens.
- **Playback** (`playback`, `miniplayer`, `processing`): native queue with
  mini/full player, queue drawer, shuffle/repeat, sleep timer, background
  event handling, job-based track resolution with progress, smart radio
  queue from `/recommend`, and listening progress sync to the native player.
- **History & lyrics** (`history`, `lyrics`): listening history screen;
  plain and line-synced lyrics views.
- **Sharing & deep links** (`song`, `server`): song, playlist, and remote
  album share links; a song deep-link resolver screen. See
  [Deep links and sharing](#deep-links-and-sharing).
- **Server setup & switching** (`server`): first-launch server screen,
  backend setup wizard, server switching from Settings, and admin screens
  for songs, storage, and users. See
  [Connecting to a backend](#connecting-to-a-backend).
- **App shell** (`app-validations`, `settings`, `profile`, `about`,
  `drawer`, `Toast`, `artwork-colors`): startup version/update gate,
  settings hub and account screen, developers page, global bottom-sheet
  drawer, toast system, and artwork-driven accent colors.

## Connecting to a backend

The active server URL is stored on-device (AsyncStorage key
`@sonic_server_url`, owned by `src/features/server/store/serverStore.ts`)
and pushed into the Axios client and native player at boot. It is validated
before saving with an unauthenticated `GET /health` request (plain `fetch`,
15 s timeout, response-body shape must identify a Sonic backend — see
[docs/contracts/server-health.md](docs/contracts/server-health.md)).

- **First launch** (no stored URL): the server-setup screen takes over.
  Enter the server address (scheme required), e.g.
  `https://sonic.example.com`. Use HTTPS: `http://` sends passwords and
  tokens unencrypted (Android cleartext traffic is enabled in `app.json`),
  so only use an `http://` address (e.g. `http://192.168.1.10:3000`) on a
  trusted LAN. If the backend
  reports `setupRequired`, the app routes into the first-launch setup
  wizard instead of login ([docs/contracts/backend-setup.md](docs/contracts/backend-setup.md)):
  it collects the one-time setup token printed by the backend installer
  plus storage/playback/API-key configuration, saves it in one request, and
  polls `/health` until the backend is ready. The database URL is entered
  only in the backend installer — never in the app.
- **Upgrades**: installs keep their stored server. There is no build-time
  server URL to adopt — a fresh install with no stored server opens server
  setup with an empty field.
- **Switching servers**: Settings → Server validates the new address, then
  performs a sequenced reset (retry-safe: every step is idempotent; if a late
  step fails the switch can stop mid-reset — signed out, possibly still on
  the old URL — and retrying finishes it) — playback stops, tokens/user,
  query cache, queue, jobs, radio state, and polling are cleared together —
  persists the new URL, re-points the native player, and routes to login.
  Nothing is reset if validation fails or the switch is cancelled.
- **Admin**: signed-in admins get song, storage, and user management
  screens (`/admin-songs`, `/admin-storage`, `/admin-users`).

Backend endpoints and shapes are documented in
[docs/contracts/](docs/contracts/README.md); the client implements only
what those contracts describe. Migration status and remaining gaps (for
example, no QR-code server entry yet) are tracked in
[docs/SELF_HOST_IMPACT.md](docs/SELF_HOST_IMPACT.md).

## Requirements

- A **development build** (`expo-dev-client`): Expo Go will not work — the
  native player and other native modules require a real build.
- **No `android/` or `ios/` folders** in the repo (managed prebuild):
  `npx expo run:android` / `run:ios` generate native projects locally, and
  EAS builds APKs from `eas.json` profiles (`development`, `preview`,
  `production`; all internal distribution).

## Run and build

```bash
npm install
npm start                 # dev server (open with the dev build)
npm run android           # prebuild + run on Android (or ios / web)
npm run lint
eas build -p android --profile preview     # or: development | production
npx tsc --noEmit          # type check
```

The `postinstall` `patch-package` step exits 0 with "No patch files found"
(there is no `patches/` directory) — harmless noise on install. Tooling
history: [docs/TOOLING.md](docs/TOOLING.md).

## Environment variables

No build-time env vars are needed for the server — it is entered in the
app at first launch (and switchable in Settings), stored on-device, and
validated via `/health` before saving. `BASE_URL`/`MEDIA_URL` start
undefined until the stored (or newly entered) server URL is applied, and
media always follows the active server.

No client-side YouTube API key: the backend holds `YOUTUBE_API_KEY`
(entered in the setup wizard) and serves search/playback itself.

## Project structure

Routes are thin wrappers in `src/app/` (expo-router file-based routing);
business logic lives in feature slices under `src/features/` (each with
`api/ components/ hooks/ screens/ store/ utils/` as needed), shared UI in
`src/components/`, neutral helpers in `src/lib/`, and the single Axios
client in `src/api/apiClient.ts`.

Start with [AGENTS.md](AGENTS.md) (agent guide, hard rules, gotchas), then
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and
[docs/FILE_INVENTORY.md](docs/FILE_INVENTORY.md) for the locked structure,
[docs/contracts/](docs/contracts/README.md) for backend contracts,
[docs/decisions/](docs/decisions/README.md) for architecture decisions, and
[docs/TOOLING.md](docs/TOOLING.md) for dev-command caveats. Pure-helper
`node:test` suites sit beside the modules they pin (compiled via
`tsconfig.test.json`); there is no app-level/e2e suite.

## Deep links and sharing

- Custom scheme: `sonic://…` (for example `sonic://playlist/<shareId>`
  redirects to the shared-playlist route; notification taps arrive as
  `sonic://notification.click` and bounce to the player).
- HTTPS universal links use the fixed host `https://music-sonic.vercel.app`
  (the Android intent-filter host in `app.json`): `/song/<externalId>`
  with `?source=itunes|ytm` (a ytm link also carries `&it=<itunesId>` when
  both ids are known — preview-only metadata the app ignores; the YouTube
  id stays the identity), `/p/<shareId>` for shared playlists (with an
  added `?issuer=<issuing server URL>`), and
  `/collections/<id>?isRemote=true` for remote albums. Cold-start and
  logged-out links survive the login detour and land on the linked content
  after sign-in.
- The share host is deliberately **not** the runtime server URL: it is the
  app's universal-link identity and must match the intent-filter host. The
  issuing server travels in the playlist link's `issuer` parameter instead.
