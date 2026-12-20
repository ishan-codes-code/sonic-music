# Contract: Admin Songs Management — **[Implemented]**

Authenticated admin screen (Settings → Manage Songs) for listing the
backend's stored song files and deleting them to free space. Deleted files
download again on demand if someone plays them. The mobile app only consumes
these endpoints.

Implementation: `src/features/server/api/adminSongsApi.ts`
(`getAdminSongs()`, `deleteAdminSong()`),
`src/features/server/hooks/useAdminSongs.ts`,
`src/features/server/screens/AdminSongsScreen.tsx`, route
`src/app/admin-songs.tsx` (admin-guarded root-stack screen, same guard as
the storage route).

## `GET /admin/songs` — **[Implemented]**

- Auth: `Authorization: Bearer <accessToken>` via the shared apiClient
  (token attach, 401 refresh, device ID as usual), 15s timeout.
- Response: `{ mode: "local" | "r2", totalCount: number,
  totalBytes: number, songs: AdminSongEntry[] }`. Each entry:
  `{ youtubeId: string, songId: string | null, title: string | null,
  artists: string[], image: string | null, sizeBytes: number (>= 0),
  lastPlayedAt: string | null }`. A missing `songId`/`title` means the
  backend has a file with no song row ("Unknown file"). Any `lastPlayedAt`
  string is accepted (invalid dates render as "Never played") so one bad
  timestamp never rejects the list — but any other malformed entry rejects
  the whole body as unexpected.
- Errors: 401 → session invalid; 403 → admin access required; 404 → backend
  too old, must be updated; 503 → storage unavailable (backend `message` when
  present, else a retry-later fallback); network/timeout → retryable;
  anything else → unexpected.

## `DELETE /admin/songs/:youtubeId` — **[Implemented]**

- Auth: same Bearer client, 30s timeout. The id is `encodeURIComponent`'d
  into the path; an unencodable id is rejected client-side without a request.
- Success: `{ deleted: true, youtubeId: string }`.
- Failure: 400 carries a `message` shown inline; 401/403/404 as above;
  409 → the song is downloading (backend `message` when present, else a
  try-again-shortly fallback); 429 → fixed "too many deletes, wait a minute"
  message; 503 → same unavailable handling as GET; timeout/connection loss
  is an UNKNOWN result (the delete may have landed), never auto-resent.

## Client-side flow

1. The screen loads on every mount (the root-stack route unmounts on leave,
   so visits never reuse a list) and on pull-to-refresh. The list lives in
   memory only — never in React Query, never on disk — so a load or refresh
   failure clears it and shows an error with Retry instead of stale rows.
2. Search and sort run locally over the loaded list (no request per
   keystroke). Search is a case-insensitive substring match over title,
   artists, and youtubeId. Sort is Largest (size desc, youtubeId asc) or
   Least recent (never played — including invalid dates — first, then oldest
   first; ties by size desc, then youtubeId asc); sorting never mutates.
3. Deletes run one at a time behind an `AlertDialog` confirm naming the
   song, the storage mode, and the freed size, with a re-download note. The
   deleting row shows progress; other rows, refresh, and retry are blocked
   (repeat-tap guarded), and refresh stays blocked until the delete settles
   so an older list can never resurrect the row.
4. Success removes the row locally and updates the header totals (count −1,
   bytes −size, clamped at zero; the totals always cover ALL songs, not the
   filter) and narrowly invalidates the `collection` + `playlistSongs` query
   caches — never a full clear. Playback is untouched: nothing stops, the
   queue is kept.
5. Unknown deletes invalidate the same caches and reload the list to show
   server truth, with an info note (retry only by pressing Delete again).
   A 403 mid-delete drops the list into a non-retryable load error; every
   other failure keeps the row and shows an error note. Leaving is always
   allowed: late results are ignored, except the global cache invalidation,
   which still runs.
6. Display: `formatBytes` is 1024-based ("1.5 KB", "2 MB"); `formatLastPlayed`
   renders "Last played 20 Nov 2026" (en-GB) or "Never played"; the title
   falls back to "Unknown file" and the subtitle to artists, the youtubeId
   for unknown files, or "Unknown Artist".
