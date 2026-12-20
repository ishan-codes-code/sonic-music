import type { MediaItem } from "@rntp/player";
import { RecommendationTrack } from "../api/recommendationApi";
import type { CleanedSearchResult } from "@/features/search";

// ─────────────────────────────────────────
// Backend Types (mirror your backend exactly)
// ─────────────────────────────────────────

export interface Artist {
  id: string;
  name: string;
}

export type Song = {
  id: string;
  trackName: string;
  albumName?: string | null;
  duration: number;
  image: string;
  externalId?: string | null;
  trackKey?: string | null;
  youtubeId: string;
  artists: Artist[];
  createdAt: Date;
  streamUrl: string;
};

// type PlaySongMetadata = {
//   trackName: string;
//   artistName: string;
//   image?: string | null;
//   externalId?: string;
//   trackKey?: string;
//   duration?: number;
// };

type BaseMetadata = {
  trackName: string;
  artistName: string;
  duration?: number;
  albumName?: string | null;
  youtubeId?: string;
};

export type PlaySongMetadata =
  | (BaseMetadata & {
      externalId: string;
      image?: string | null;
      trackKey?: string;
    })
  | (BaseMetadata & {
      trackKey: string;
      externalId?: undefined;
      image?: string | null;
    })
  | (BaseMetadata & {
      youtubeId: string;
      externalId?: undefined;
      trackKey?: undefined;
      image?: string | null;
    });

export type PlaySongDto = { songId: string } | PlaySongMetadata;

export type PlayResponseDto =
  | { type: "ready"; song: Song; playbackToken: string }
  | { type: "job"; jobId: string };

/**
 * POST /song/:id/correct bodies. 200 carries { changed: false } (same video
 * already); 201 carries a download job for the replacement audio.
 */
export type CorrectSongResponseDto =
  | { changed: false }
  | { changed: true; type: "job"; jobId: string };

/** Discriminated outcome of a song-audio correction request. */
export type CorrectionResult =
  | { kind: "unchanged" }
  | { kind: "job"; jobId: string }
  | { kind: "conflict"; existingSongId: string; message: string }
  | { kind: "invalid"; message: string }
  | { kind: "notFound" };

/**
 * A playlist track as served by GET /playlist/:id/songs. Ready tracks carry
 * a playable `streamUrl`; tracks whose file is missing (Local backend)
 * carry `streamUrl: ''` plus a `jobId` marker — but no job exists for it.
 * The client starts the download on demand (POST /song/play { songId }),
 * then plays the returned song.
 */
export type PlaylistTrack = Song & {
  jobId?: string;
};

// ─────────────────────────────────────────
// RNTP Types
// ─────────────────────────────────────────

export type TrackSource =
  | "play"
  | "playNext"
  | "addToQueue"
  | "playlist";

// Extends RNTP's Track so the player always has your Song attached
export type PlaybackTrack = MediaItem & {
  song: Song; // full Song object, always accessible from queue
  isManualAdd?: boolean;
  source?: TrackSource;
  mimeType?: string;
};

// ─────────────────────────────────────────
// Zustand Store State
// ─────────────────────────────────────────

export type PlaybackStatus =
  | "idle" // nothing loaded
  | "loading" // API call in flight
  | "playing"
  | "paused"
  | "stopped"
  | "error";

export type ExtendedRepeatMode = "off" | "queue" | "track" | "once";

export type QueueType = "playlist" | "radio" | "manual" | "list";

export type SleepTimer = {
  type: "time" | "track";
  seconds?: number; // Original duration in seconds selected by user
  remainingSeconds?: number; // Native active remaining seconds
} | null;

export type PlaybackState = {
  // Mode
  queueType: QueueType;
  playlistMeta: {
    playlistId: string;
    total: number;
  } | null;
  // Active album / remote collection / mix (list mode only, like playlistMeta).
  listMeta: {
    listId: string;
    total: number;
  } | null;

  // Queue Pointer for "Add to Queue"
  manualInsertIndex: number | null;
  queueRevision: number;
  // Last native active index, published on every MediaItemTransition
  // (including transitions between duplicate songs, which no other field
  // can observe). Null until the first transition or resync.
  activeIndex: number | null;

  // Current song
  currentSong: Song | null;
  currentTrack: PlaybackTrack | null;

  // Player state
  status: PlaybackStatus;
  position: number; // seconds
  duration: number; // seconds
  error: string | null;

  // Future: job polling support
  pendingJobId: string | null;

  // Stream state (direct playable URL returned on Song)
  streamUrl: string | null;

  // Repeat mode
  repeatMode: ExtendedRepeatMode;

  // Shuffle
  shuffleEnabled: boolean;

  // Sleep Timer
  sleepTimer: SleepTimer;

  // Map to keep track of full PlaybackTrack objects
  trackMap: Record<string, PlaybackTrack>;
};

export type ResolvedStream = {
  song: Song;
  playbackToken: string;
};

export type PlayJobResponse = {
  status: string;
  retryAfter?: number;
  song?: Song;
  playbackToken?: string;
  progress?: number;
  message?: string;
};

export type SmartQueueStatus = "enriching" | "resolving" | "ready" | "failed";

export type SmartQueueTrack = {
  id: string;
  recommendation: RecommendationTrack;
  status: SmartQueueStatus;
  song: Song | null;
  playbackToken?: string;
  enrichedTrack?: CleanedSearchResult | null;
  jobId: string | null;
  mediaId: string | null;
};
