# Contract: Playback

Implementation: `src/features/playback/api/playback.api.ts`, `src/features/playback/api/playbackApi.ts`,
`src/features/playback/services/pollingResolver.ts`, `src/features/playback/utils/playbackHelpers.ts`,
`src/features/playback/api/recommendationApi.ts`, `src/features/playback/services/playerSetup.ts`.
All endpoints require Bearer auth unless noted.

## Shared shapes — **[Confirmed]** (client types)

- `Song`: `{ id, trackName, albumName?, duration: number (seconds), image: string, externalId?, trackKey?,
  youtubeId: string, artists: [{ id, name }], createdAt, streamUrl: string }`.
  Note: `createdAt` is typed `Date` but arrives over JSON (no runtime parsing observed) — treat as ISO string at runtime.
- `PlaybackTrack` (client-only): RNTP `MediaItem` + `song: Song` + optional `isManualAdd`/`source`/`mimeType`.

## `POST /song/play` — **[Confirmed]**

- Body — one of:
  - `{ songId: string }`, or
  - `{ trackName, artistName, duration?, image?, albumName?, externalId, trackKey?, youtubeId? }` (external/iTunes-origin), or
  - `{ trackName, artistName, duration?, image?, albumName?, trackKey, youtubeId? }` (recommendation-origin), or
  - `{ trackName, artistName, duration?, image?, albumName?, youtubeId }` (YouTube Music search-origin; no `externalId`/`trackKey`).
  The client validates these shapes before sending (`resolveStream()`).
- Search rows build their payload via `buildPlayPayload()` (`search/utils/playPayload.ts`): iTunes rows
  send `externalId`, YouTube Music rows send `youtubeId`, both send `albumName` and the
  `durationToSeconds()` duration. Radio resolve payloads (`playback/utils/resolvePayload.ts`) forward
  the recommendation's `youtubeId` hint in both branches, plus `albumName` from the iTunes
  enrichment when matched.
- Response — one of:
  - Ready: `{ type: "ready", song: Song, playbackToken: string }`
  - Job: `{ type: "job", jobId: string }` → client registers the job and polls.
- Audio playback uses `song.streamUrl` verbatim with header `Authorization: Bearer <playbackToken>`.
  The app never rebuilds the URL or substitutes the user's access token (the stream
  endpoints reject login tokens). Headers ride on the RNTP `MediaItem` itself, so they
  are attached before the native player starts loading — no delay workaround exists.
  Playback state (`store.streamUrl`) always holds the backend-provided URL; a missing
  URL reads as pending/unavailable, never as a playable URL.

## `GET /song/job/:jobId` — **[Confirmed]** (as handled by the client)

- Response fields read by the client: `status: string`, `retryAfter?: number`,
  `song?: Song`, `playbackToken?: string`, `progress?: number`, `message?: string`.
  NOTE: the backend reports `active` both while a job waits in the worker queue and while
  it downloads — the two are indistinguishable in the response, so the client polls
  either way (correct for both; only the Processing-tab label is imprecise).
- Statuses handled: `busy` (sleep `retryAfter` seconds, default 5, then resume rapid polling),
  `completed`/`finished` (requires `song` + `playbackToken`, else client throws),
  `failed` (throws `message`), anything else is treated as pending with staged backoff.
- Client polling caps at 5 minutes total, then throws `Job timeout`. Network drops retry silently.
  HTTP 429 is temporary, not a failure: the client honors `Retry-After` (exact or `-suffixed`
  header, seconds or HTTP-date; numeric body `retryAfter` as fallback), else backs off on the
  poll-stage interval with escalation; the wait neither fails the job nor counts against its
  timeout, and stays responsive to cancellation (parsing in `services/rateLimit.ts`).
  Other HTTP error statuses fail the job immediately.

## `POST /song/:id/correct` — **[Confirmed]** (task contract; backend may not be deployed yet)

- JWT. `:id` is the song UUID. Body: `{ url: string }` (max 300 chars; client also caps input at 300).
- `400 { message: "That doesn't look like a YouTube link." }` → client shows the message under the input.
- `404 { message: 'Song not found' }` → client shows "This song no longer exists."
- `200 { changed: false }` → same video already; client shows "That's already the current version."
- `409 { message: 'Another song already uses this video.', existingSongId: string }` → client shows
  "That video already exists as another song." with a "Play that song" action (`play({ songId })`).
- `201 { changed: true, type: 'job', jobId: string }` (`jobId` = new YouTube id) → client polls the
  existing `GET /song/job/:jobId` (same statuses/shape as the play flow); on completed the song DTO
  keeps its id with the new `youtubeId`/duration/stream URL + fresh `playbackToken`, and the client
  swaps it into every queued copy in place.
- Client mapping: `utils/correctionResult.ts` (`mapCorrectionResult`); call: `correctSong()` in
  `api/playbackApi.ts`; background worker: `services/songCorrectionService.ts`.

## `GET /song/:id/lyrics` — **[Confirmed]** (backend-sonic PR #29)

- JWT. `:id` is the song UUID (`Song.id`). (The backend also serves
  `/songs/:id/lyrics`; the app uses `/song/` like its other calls.)
- `200 { status: 'synced' | 'plain' | 'instrumental' | 'none', synced: { t: number (ms), text: string }[] | null, plain: string | null, source: 'lrclib' | null }`.
  `status: 'synced'` means `synced` is non-empty and sorted by `t`; `plain`
  may also be present alongside it.
- `404` = unknown song → the app shows "No lyrics for this song" (no retry).
- `503` = transient LRCLIB failure (not cached by the backend) → the app
  shows "Couldn't load lyrics" with a Retry button.
- Error toasts for this endpoint are suppressed in `src/api/requestPolicy.ts`
  (`isLyricsRequest`): every failure renders inline in the lyrics view.
- A completed song correction invalidates the lyrics keys
  (`utils/correctionCaches.ts`): the backend re-matches lyrics after a
  correction changes duration.
- Implementation: `lyrics/api/lyricsApi.ts` (`lyricsApi.get`), `lyrics/hooks/useLyrics.ts`
  (React Query on `lyricsKeys.song(id)`, 10-minute staleTime, retry 1, enabled
  only while the lyrics view is open), `lyrics/components/LyricsView.tsx`
  (synced / plain / state picker).

## `POST /listening/event` — **[Partial]**

- Body: `{ id?, songId?, durationListenedSeconds?, completed?, isManualAdd? }` (all optional client-side).
- Response shape is untyped in the client.

## Native progress sync — **[Partial]**

- The native player POSTs to `{BASE_URL}/listening/progress-sync` every 30s (configured at setup).
  `Authorization: Bearer <historyToken>` headers are pushed from JS on mount/foreground (fetched
  when missing or < 7 days to expiry), restored after player recreation, and cleared on every
  session end. With no usable history token (old backend, fetch failure) the header falls back
  to the access token — the old behavior.
- Request body and response shapes are owned by the native module and were not verified — do not document
  further without reading `@rntp/player` or backend code.

## `GET /recommend?limit=&seedSongId=` — **[Confirmed]** (as consumed)

- Response: array of `{ trackName, artistName, image, duration, trackKey, youtubeId?, score }`, mapped by the
  client to `{ title, artist, image, duration, trackKey, youtubeId?, score }` (`youtubeId` is nullable per item).
- Default `limit` is 20. Optional `seedSongId` (UUID of a backend `Song`): per the backend
  contract it becomes the top seed and is excluded from the results. The client sends it only
  when the radio session has an anchor — the tapped song's id, kept in `smartQueueService`
  and attached to every fetch in that session (first load, append, reseed, retry).
- 429 or any error → client returns `[]` (radio silently starves).

## `POST /listening/taste-signal` — **[Partial]** (request confirmed, response unverified)

- Body: `{ songId: string (Song.id UUID), signalType: "manual_queue" | "play_next" }`.
- Sent fire-and-forget when the user manually queues a song via `addToQueue` (`manual_queue`)
  or `playNext` (`play_next`); the client ignores the response and never throws.
- Backend (unverified client-side): signals from the last 2 hours become the top-weighted
  seeds of `/recommend`.
