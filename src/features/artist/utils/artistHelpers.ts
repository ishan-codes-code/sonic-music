import { extractYear, formatDuration, upgradeArtwork } from '../../search/utils/itunesHelpers';
import type {
  CleanedSearchResult,
  ItunesAlbumResult,
  ItunesSongResult,
} from '../../search/types';
import type {
  ArtistRelease,
  DeezerArtistCandidate,
  ReleaseKind,
} from '../types';

// iTunes Lookup returns the same track/collection shapes as Search, so the
// lookup mappers reuse the search result types (type-only import).

/**
 * Normalize an artist name for comparison: lowercase, diacritics stripped,
 * whitespace collapsed. Punctuation is kept (see matchDeezerArtist for the
 * punctuation-stripped fallback pass).
 */
export const normalizeArtistName = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const stripPunctuation = (normalized: string): string =>
  normalized
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Whether two artist names refer to the same artist: exact normalized match,
 * or alphanumeric-only equality bridging hyphen/space/punctuation
 * differences (e.g. "JAY Z" vs "JAŸ-Z", "AC/DC" vs "ACDC").
 */
export function isArtistNameEquivalent(a: string, b: string): boolean {
  const normA = normalizeArtistName(a);
  const normB = normalizeArtistName(b);
  if (normA === normB) return true;

  // Compare alphanumeric-only to bridge hyphen/space/punctuation differences
  // (e.g. "JAY Z" vs "JAŸ-Z", "AC/DC" vs "ACDC")
  const alphaA = normA.replace(/[^a-z0-9]/g, '');
  const alphaB = normB.replace(/[^a-z0-9]/g, '');
  return alphaA.length > 0 && alphaA === alphaB;
}

/**
 * Pick the Deezer candidate that is actually the requested artist. Exact
 * normalized match wins; otherwise a single punctuation-stripped match is
 * accepted. Anything else returns null so a wrong artist's portrait, fans,
 * and related artists never render on the page.
 */
export function matchDeezerArtist<T extends DeezerArtistCandidate>(
  targetName: string,
  candidates: readonly T[],
): T | null {
  const target = normalizeArtistName(targetName);
  if (!target) return null;

  const exact = candidates.find((c) => normalizeArtistName(c.name) === target);
  if (exact) return exact;

  const strippedTarget = stripPunctuation(target);
  if (!strippedTarget) return null;
  return (
    candidates.find((c) => stripPunctuation(normalizeArtistName(c.name)) === strippedTarget) ??
    null
  );
}

/**
 * Compact fan count for the hero meta line: "1.4M fans", "82K fans",
 * "420 fans". Returns null when there is nothing worth showing.
 */
export function formatFanCount(count: number | null | undefined): string | null {
  if (typeof count !== 'number' || !Number.isFinite(count) || count <= 0) {
    return null;
  }
  if (count >= 1_000_000) {
    return `${trimZeros(count / 1_000_000)}M fans`;
  }
  if (count >= 1_000) {
    return `${trimZeros(count / 1_000)}K fans`;
  }
  return `${Math.floor(count)} fans`;
}

const trimZeros = (value: number): string =>
  value.toFixed(1).replace(/\.0$/, '');

/**
 * Split songs into pager columns of `perColumn` rows. Columns fill in order,
 * so only the last column can be short.
 */
export function chunkSongsIntoColumns<T>(songs: readonly T[], perColumn = 4): T[][] {
  const columns: T[][] = [];
  for (let i = 0; i < songs.length; i += perColumn) {
    columns.push(songs.slice(i, i + perColumn));
  }
  return columns;
}

/**
 * Classify a discography release. iTunes suffixes collection names with
 * " - Single" / " - EP"; trackCount backs the call when present.
 */
export function classifyReleaseKind(
  collectionName: string,
  trackCount?: number,
): ReleaseKind {
  if (trackCount === 1 || / - Single$/i.test(collectionName)) return 'single';
  if (trackCount !== undefined && trackCount <= 6 && / - EP$/i.test(collectionName)) {
    return 'ep';
  }
  return 'album';
}

/**
 * Order discography releases: dedupe by id, full albums first (newest
 * releaseDate first), then EPs + singles (newest first). Releases without a
 * date sort last within their group.
 */
export function sortArtistReleases(releases: readonly ArtistRelease[]): ArtistRelease[] {
  const seen = new Set<string>();
  const deduped = releases.filter((r) => {
    if (seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });

  const byDateDesc = (a: ArtistRelease, b: ArtistRelease): number => {
    if (!a.releaseDate && !b.releaseDate) return 0;
    if (!a.releaseDate) return 1;
    if (!b.releaseDate) return -1;
    if (a.releaseDate === b.releaseDate) return 0;
    return a.releaseDate < b.releaseDate ? 1 : -1;
  };

  const albums = deduped.filter((r) => r.kind === 'album').sort(byDateDesc);
  const rest = deduped.filter((r) => r.kind !== 'album').sort(byDateDesc);
  return [...albums, ...rest];
}

/** iTunes Lookup `track` → playable song row (same shape as search songs). */
export const mapItunesLookupTrack = (item: ItunesSongResult): CleanedSearchResult => ({
  id: String(item.trackId),
  title: item.trackName ?? '',
  artist: item.artistName ?? '',
  album: item.collectionName ?? '',
  artwork: upgradeArtwork(item.artworkUrl100),
  preview: item.previewUrl ?? '',
  duration: formatDuration(item.trackTimeMillis),
  durationSec:
    item.trackTimeMillis > 0 ? Math.round(item.trackTimeMillis / 1000) : undefined,
  year: extractYear(item.releaseDate),
  genre: item.primaryGenreName ?? '',
  type: 'song',
});

/** iTunes Lookup `collection` → discography release. */
export const mapItunesLookupCollection = (item: ItunesAlbumResult): ArtistRelease => ({
  id: String(item.collectionId),
  title: item.collectionName ?? '',
  artwork: upgradeArtwork(item.artworkUrl100),
  releaseDate: item.releaseDate,
  year: extractYear(item.releaseDate),
  genre: item.primaryGenreName ?? '',
  kind: classifyReleaseKind(item.collectionName ?? '', item.trackCount),
  trackCount: item.trackCount,
});
