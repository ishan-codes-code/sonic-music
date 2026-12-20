// Pure recents rules for the Search screen's mixed recents list.
//
// Recents hold songs, albums and artists together (most-recent first,
// capped). Identity is (type, id), not id alone: an album and a song can
// share a numeric id, and neither may evict the other. Artists add the
// provider: a Deezer artist and an iTunes artist can share a numeric id
// across catalogs, so their identity is (type, provider, id) — songs and
// albums keep (type, id). Rows persisted before albums/artists were
// stored may carry no `type` at runtime; those are songs (the historical
// default), and artist rows without a `source` are iTunes (ditto). No RN
// imports so the node:test suite beside this file can pin the rules.

export const MAX_RECENT_ITEMS = 20;

type RecentLike = {
  id: string;
  type?: string | null;
  source?: string | null;
};

/** Entity type of a recents row; legacy rows without one are songs. */
export function effectiveRecentType(item: RecentLike): string {
  return item.type && item.type.length > 0 ? item.type : 'song';
}

/**
 * Catalog provider of a recents row (`deezer` vs `itunes`); rows without
 * a source are iTunes (the historical default — see CleanedSearchResult).
 */
export function effectiveRecentSource(item: RecentLike): string {
  return item.source && item.source.length > 0 ? item.source : 'itunes';
}

/**
 * Stable list key / identity for a recents row: `${type}:${id}` for
 * songs/albums, `artist:${provider}:${id}` for artists so same-id
 * artists from different catalogs never overwrite each other.
 */
export function recentItemKey(item: RecentLike): string {
  const type = effectiveRecentType(item);
  if (type === 'artist') {
    return `artist:${effectiveRecentSource(item)}:${item.id}`;
  }
  return `${type}:${item.id}`;
}

/**
 * Inserts `item` at the front, dropping any existing entry with the same
 * identity key (see recentItemKey) and capping the list at `maxItems`
 * (oldest fall off).
 */
export function addRecentItem<T extends RecentLike>(
  list: readonly T[],
  item: T,
  maxItems: number = MAX_RECENT_ITEMS,
): T[] {
  const key = recentItemKey(item);
  return [item, ...list.filter((entry) => recentItemKey(entry) !== key)].slice(
    0,
    maxItems,
  );
}

/**
 * Removes entries by id. When `type` is given only the entry with the
 * matching identity key goes (artists matched on provider too, via
 * `source`); omitted `type` (legacy callers) removes by id alone.
 */
export function removeRecentEntry<T extends RecentLike>(
  list: readonly T[],
  id: string,
  type?: string | null,
  source?: string | null,
): T[] {
  if (type === undefined || type === null) {
    return list.filter((entry) => entry.id !== id);
  }
  const targetKey = recentItemKey({ id, type, source: source ?? undefined });
  return list.filter((entry) => recentItemKey(entry) !== targetKey);
}
