import type { Song } from "@/features/playback";

export interface Playlist {
  id: string;
  name: string;
  description: string | null;
  thumbnailUrl: string[] | null;
  isPublic: boolean;
  createdAt: string;
  isSystem: boolean;
  songCount?: number;
  /**
   * Public share id (`/p/<shareId>` link) when the playlist is published,
   * else null. `isPublic` means "published"; sharing needs ≥1 song.
   */
  shareId: string | null;
}

/** POST /playlist/create — always creates private (no `isPublic`). */
export interface CreatePlaylistPayload {
  name: string;
  description: string | null;
}

export interface PlayListReqPayload {
  name: string;
  description: string | null;
  isPublic: boolean;
}

export type PlaylistSong = Song & {
  position?: number;
  /**
   * Present only on missing-file tracks (Local backend): the track's
   * `streamUrl` is '' and its download must start on demand (POST
   * /song/play { songId }) before playback. Names no live job.
   */
  jobId?: string;
};

export interface AddSongToPlaylistPayload {
  playlistId: string;
  songId: string;
}

export interface AddSongToPlaylistResponse {
  message: string;
}

/** One preview row: metadata only (no backend song id — audio resolves on play). */
export interface SharedPlaylistTrack {
  youtubeId: string;
  trackName: string;
  artists: string[];
  albumName?: string;
  duration: number;
  image?: string;
  externalId?: string;
}

/** GET /playlist/shared/:shareId/preview. */
export interface SharedPlaylistPreview {
  name: string;
  description: string | null;
  tracks: SharedPlaylistTrack[];
  trackCount: number;
}

/** POST /playlist/shared/:shareId/save — creates a private copy. */
export interface SaveSharedPlaylistResult {
  id: string;
  name: string;
  trackCount: number;
}

export interface PlaylistWithSongs {
  id: string;
  name: string;
  description: string | null;
  thumbnailUrl: string | string[] | null
  isPublic: boolean;
  isSystem: boolean;
  shareId: string | null;
  user: {
    id: string;
    name: string;
    email: string;
  }
  tracks: PlaylistSong[]
  playbackToken: string;
  createdAt: string;
  updatedAt: string;
}