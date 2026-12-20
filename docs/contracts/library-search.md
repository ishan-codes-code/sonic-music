# Contract: Library, History, Search

Backend implementation: `src/features/library/api/library.api.ts`, `src/features/library/types/index.ts`,
`src/features/history/api/historyApi.ts`, `src/features/collections/hooks/useCollection.ts`.
All backend endpoints require Bearer auth.

## Playlists — **[Confirmed]**

- `Playlist`: `{ id, name, description: string|null, thumbnailUrl: string[]|null, isPublic: boolean,
  createdAt: string, isSystem: boolean, songCount?: number, shareId: string|null }`
  (`/:id` and `/:id/songs` include `shareId` too; `isPublic` means "published").
- `GET /playlist/getAll` → `Playlist[]`.
- `GET /playlist/:playlistId` → `Playlist`.
- `POST /playlist/create` body `{ name, description: string|null }` → `Playlist`. ALWAYS creates
  private (`isPublic` is ignored — the client no longer sends it). Backend caps: name 150,
  description 255 chars (the client enforces both via `maxLength` + a near-limit counter).
- `PATCH /playlist/:playlistId` body partial `{ name, description, isPublic }` → `Playlist`.
  `{ isPublic: true }` publishes (needs ≥1 song, else 400) and returns the playlist incl. `shareId`;
  `{ isPublic: false }` unpublishes.
- Sharing failures carry `{ message, code }`: 503 `SHARING_UNAVAILABLE`, 429
  `SHARING_RATE_LIMITED`, 404 `SHARE_NOT_FOUND` (client maps codes to copy in
  `library/utils/shareErrors.ts`; the global error toast stays silent for them).
- `DELETE /playlist/:playlistId` → `{ message: string }`.
- `GET /playlist/:playlistId/songs` → `PlaylistWithSongs`: playlist fields + `user: { id, name, email }`
  + `tracks: PlaylistSong[]` + **`playbackToken: string`** (scoped token the client reuses for every track it queues)
  + `createdAt`/`updatedAt`. NOTE: `thumbnailUrl` here is typed `string | string[] | null`, while base
  `Playlist` types it `string[] | null` — inconsistent, do not assume one shape.
  `PlaylistSong` is `Song` + `position?` + `jobId?`. On a Local backend a track whose file is
  missing arrives as `streamUrl: ""` with a `jobId` marker — but no job exists for it
  (the backend no longer starts downloads at playlist load). The client starts each
  download on demand through `POST /song/play { songId }` (`resolveStream`: `ready`
  inserts with no polling, `job` registers in the shared job store and polls
  `GET /song/job/:jobId`, one resolve per song) and inserts the returned song — with
  its own playback token — at its playlist-order position; empty URLs never enter the
  native queue. Only the next `PLAYLIST_RESOLVE_WINDOW` (5) unplayed songs in current
  play order resolve eagerly in the background (one at a time, same planner as lists);
  entries beyond the window stay pending until playback advances, a tap starts them,
  or a toggle/reorder re-aims the window (`usePlaylistPlayback.playPlaylist()` +
  `playlistPendingService.ts`, predicates in `utils/streamHelpers.ts`).
- `POST /playlist/song/add` body `{ playlistId, songId }` → `{ message: string }`.
- `DELETE /playlist/:playlistId/song/:songId` → `{ message: string }`.
  404 `"Song not found in playlist"` is benign (double-tap/race) and intentionally un-toasted.
- `GET /playlist/song/:songId` → `string[]` (playlist IDs containing the song).
- `GET /playlist/shared/:shareId/preview` → `{ name, description, tracks, trackCount }` with
  `tracks: [{ youtubeId, trackName, artists: string[], albumName?, duration, image?, externalId? }]`
  (metadata only — audio resolves when played). Powers `/p/[id]` (`SharedPlaylistScreen`).
- `POST /playlist/shared/:shareId/save` → `{ id, name, trackCount }`: creates a private copy
  (name collisions become `"Name (2)"`); the client invalidates `userPlaylists` and replaces
  to the new collection.
- Share link: `https://music-sonic.vercel.app/p/<shareId>` (`SHARE_LINK_BASE` in `src/lib/`,
  id pattern `^[A-Za-z0-9]{10}$`); `sonic://playlist/<shareId>` links rewrite to `/p/<shareId>`
  via `+native-intent` (pure mapper + link helpers in `library/utils/playlistShareLink.ts`).

## Listening history — **[Confirmed]**

- `GET /listening/history?limit=&offset=` → `ListeningEvent[]` (client pages 20 at a time, offset-based).
- `ListeningEvent`: `{ id, userId, songId, playedAt: string, durationListenedSeconds: number,
  completed: boolean, song: HistorySong }`.
- `HistorySong`: `{ id, trackName, albumName, image, duration, youtubeId, artists: [{ id, name, normalizedName }] }`.
- `DELETE /listening/history/:id` → response ignored by the client; invalidates the history query.

## Backend song search (`GET /search`) — **[Confirmed]**

- `GET /search?q=<query>&limit=<n>` → array of `{ youtubeId, trackName, artistName, albumName|null,
  durationSec|null, image|null, source: 'ytm' }`. The client sends `limit: 15` and maps each item to a
  `CleanedSearchResult` with `source: 'ytm'` and `id`/`youtubeId` set to the video id
  (`search/api/ytmSearch.api.ts`, pure mapping in `search/utils/ytmHelpers.ts`).
- Used two ways: forced when the Search screen's "YouTube Music" chip is selected (persisted in
  AsyncStorage, default OFF), or as an automatic fallback when the iTunes search returns nothing or
  fails with a non-abort error (`searchWithFallback` in `search/utils/`; aborts propagate and never
  fall back). Fallback rows carry `source: 'ytm'` like forced ones, so play payloads, the
  queue card marker, and Share treat both identically (ytm rows share `source=ytm` links,
  with a preview-only `&it=<itunesId>` added only when the sharing row already holds a
  valid iTunes id alongside the video id; the receiver resolves by the video id and
  ignores `it`).
- Also resolves shared YouTube Music links: `SongDeepLinkRouteScreen` queries `q=<videoId>`
  and plays the exact `youtubeId` match (`source=ytm` receiver path). Whether the backend
  matches a bare video id this way is assumed, not verified.
- `CleanedSearchResult` also carries `durationSec?` (exact seconds; the iTunes mappers set it from
  `trackTimeMillis`, absent on rows persisted before it existed) alongside the `duration` display
  string that older persisted rows still parse from.

## Third-party (NOT backend contracts)

- iTunes Search (`itunes.apple.com/search`), iTunes Lookup (`itunes.apple.com/lookup`), and Apple RSS
  charts (`rss.marketingtools.apple.com/api/v2/in/music/…`) are called directly with `fetch`/`axios`
  (no auth headers). Response mapping lives in `search/api/itunes.api.ts`, `artist/api/artist.api.ts`
  (Lookup catalog + pure mappers in `artist/utils/artistHelpers.ts`), `collections/api/collections.api.ts`,
  `home/api/feed.api.ts`, plus inline copies in `smartQueueService.ts` and `SongDeepLinkRouteScreen.tsx`.
  Region is hardcoded to `in` (India) on search/enrichment calls.
- Deezer public API (`api.deezer.com/search/artist` + `/artist/:id/related`, no auth) enriches the
  Artist page with portrait, fan count, and related artists (`artist/api/artist.api.ts`, fail-open
  with a 7s timeout; candidates must name-match via `matchDeezerArtist()` before use). The same
  `/search/artist` endpoint powers artist rows on the Search screen (`searchDeezerArtists()` in
  `search/api/deezerSearch.api.ts`, pure mapping in `search/utils/deezerHelpers.ts`), with
  `searchItunesArtists()` as fallback via `searchWithFallback`.
- Version/update config comes from a GitHub Raw JSON (`app-config-sonic`) — shape `VersionConfig` in
  `app-validations/services/versionService.ts`. This gates maintenance/force/OTA screens, not music data.
