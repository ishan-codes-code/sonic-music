// --------------------------------------------------------------------------
// Pure Favorites-first ordering for the Library list (zero imports).
//
// The Favorites playlist (the id on `user.favoritesPlaylistId`, the system
// playlist) renders as the FIRST item of the same playlist list as every
// other playlist — grid and list layouts alike — with the rest keeping
// their current order below it. This module stays dependency-free so the
// node:test suite next to it executes the EXACT ordering the screen runs.
// --------------------------------------------------------------------------

/** Minimal shape the helpers need — `Playlist` satisfies it. */
export interface FavoritesCandidate {
  id: string;
  isSystem?: boolean;
}

/**
 * True for the Favorites playlist: the id matches the user's
 * `favoritesPlaylistId`, or the server flags it as the system playlist.
 * Either signal alone identifies it (a stale user object must not lose the
 * match, and a missing system flag must not either).
 */
export function isFavoritesPlaylist(
  playlist: FavoritesCandidate | null | undefined,
  favoritesPlaylistId: string | null | undefined,
): boolean {
  if (!playlist) return false;
  if (
    favoritesPlaylistId != null &&
    favoritesPlaylistId !== '' &&
    playlist.id === favoritesPlaylistId
  ) {
    return true;
  }
  return playlist.isSystem === true;
}

/**
 * Favorites first, everything else in its current order (stable). No match
 * returns the input order unchanged. Always a new array.
 */
export function orderFavoritesFirst<T extends FavoritesCandidate>(
  playlists: readonly T[],
  favoritesPlaylistId: string | null | undefined,
): T[] {
  const favorites = playlists.filter((playlist) =>
    isFavoritesPlaylist(playlist, favoritesPlaylistId),
  );
  if (favorites.length === 0) return [...playlists];
  const rest = playlists.filter(
    (playlist) => !isFavoritesPlaylist(playlist, favoritesPlaylistId),
  );
  return [...favorites, ...rest];
}
