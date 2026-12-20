// --------------------------------------------------------------------------
// Pure collection-control derivation (zero runtime imports).
//
// The hero pill + sticky toggle must bind to the INSTALLED queue for this
// collection, not merely to published meta: list/playlist startup publishes
// meta before the first track installs (optimistic song with
// `currentTrack === null`), so a status event from the still-loaded
// previous queue must not light up this collection's Pause/Resume. While
// pending, controls stay busy and toggle presses are no-ops. node:test
// executes the EXACT derivation the screen runs.
// --------------------------------------------------------------------------

import type { PlaybackStatus } from '@/features/playback/types';

export type CollectionControlState =
  /** Not this collection's queue (or installed but stopped): Play starts it. */
  | 'idle'
  /**
   * Meta published, first track not installed yet: busy, toggle no-op.
   * (Startup failure — status `error`/`idle` with meta kept — falls back
   * to `idle` instead, so Play can retry.)
   */
  | 'pending'
  /** Installed, buffering: busy, toggle no-op. */
  | 'loading'
  | 'playing'
  | 'paused';

export interface CollectionControlInput {
  collectionId: string | undefined;
  playlistMetaId: string | null;
  listMetaId: string | null;
  /**
   * The installed queue belongs to this collection: meta matches AND a
   * track is installed (`currentTrack !== null`). Startup publishes meta
   * before installing the first track, so meta alone is not enough.
   */
  isInstalled: boolean;
  status: PlaybackStatus;
}

export function deriveCollectionControlState(
  input: CollectionControlInput,
): CollectionControlState {
  const { collectionId, playlistMetaId, listMetaId, isInstalled, status } = input;
  const metaMatches =
    !!collectionId &&
    (playlistMetaId === collectionId || listMetaId === collectionId);
  if (!metaMatches) return 'idle';
  if (!isInstalled) {
    // Startup failure (setError) and the dead-service path (idle) leave
    // meta published with no track installed: fall back to Play so the
    // user can retry. 'playing'/'paused' here are stale events from the
    // previous queue, so the A → B race stays closed as 'pending'.
    return status === 'error' || status === 'idle' ? 'idle' : 'pending';
  }
  if (status === 'playing') return 'playing';
  if (status === 'paused') return 'paused';
  if (status === 'loading') return 'loading';
  return 'idle';
}
