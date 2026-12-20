/** Lifecycle of a lyrics fetch for one song. */
export type LyricsStatus = 'synced' | 'plain' | 'instrumental' | 'none';

/** One synced line: timestamp in milliseconds + display text. */
export type SyncedLine = {
  t: number;
  text: string;
};

/** `GET /song/:id/lyrics` response (see `docs/contracts/playback.md`). */
export type LyricsResponse = {
  status: LyricsStatus;
  synced: SyncedLine[] | null;
  plain: string | null;
  source: 'lrclib' | null;
};
