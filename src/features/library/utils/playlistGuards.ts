// --------------------------------------------------------------------------
// Pure playlist guards (imports only the dependency-free Favorites matcher,
// so the node:test suite next to this file runs standalone).
//
// The user's default Favorites playlist (the id on
// `user.favoritesPlaylistId`, the system playlist) can never be deleted:
// every delete entry point gates through `canDeletePlaylist`, and the
// confirm handlers refuse to run for it (defense in depth).
// --------------------------------------------------------------------------

import {
  isFavoritesPlaylist,
  type FavoritesCandidate,
} from './favoritesFirst';

/**
 * False for the Favorites playlist — `isSystem` OR id matching the user's
 * `favoritesPlaylistId` (either signal alone identifies it) — and for
 * nullish input; true for everything else.
 */
export function canDeletePlaylist(
  playlist: FavoritesCandidate | null | undefined,
  favoritesPlaylistId: string | null | undefined,
): boolean {
  if (!playlist) return false;
  return !isFavoritesPlaylist(playlist, favoritesPlaylistId);
}
