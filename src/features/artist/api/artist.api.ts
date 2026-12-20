import { searchItunesArtists } from '@/features/search/api/itunes.api';
import type {
  ItunesAlbumResult,
  ItunesArtistResult,
  ItunesSongResult,
} from '@/features/search/types';
import {
  isArtistNameEquivalent,
  mapItunesLookupCollection,
  mapItunesLookupTrack,
  matchDeezerArtist,
  sortArtistReleases,
} from '../utils/artistHelpers';
import type {
  ArtistCatalog,
  ArtistEnrichment,
  DeezerArtistCandidate,
  DeezerRelatedArtist,
} from '../types';

const ITUNES_LOOKUP_URL = 'https://itunes.apple.com/lookup';
const DEEZER_API_URL = 'https://api.deezer.com';
// Deezer must never stall the page: its own timeout (merged with the query
// signal below) plus fail-open handling in the hook.
const DEEZER_TIMEOUT_MS = 7000;

type LookupItem = ItunesArtistResult | ItunesSongResult | ItunesAlbumResult;

interface LookupResponse {
  resultCount: number;
  results: LookupItem[];
}

async function fetchLookup(
  artistId: string,
  entity: 'song' | 'album',
  signal: AbortSignal | undefined,
  limit: number,
  sortRecent: boolean,
): Promise<LookupResponse> {
  // iTunes Lookup rejects comma-separated entities, so songs and albums are
  // fetched as two parallel requests (see fetchArtistCatalog).
  const sort = sortRecent ? '&sort=recent' : '';
  const response = await fetch(
    `${ITUNES_LOOKUP_URL}?id=${artistId}&entity=${entity}&country=in&limit=${limit}${sort}`,
    { signal },
  );
  if (!response.ok) {
    throw new Error('Failed to fetch artist from iTunes API');
  }
  return (await response.json()) as LookupResponse;
}

/**
 * The artist's canonical iTunes catalog: Top Songs + Discography. Both
 * Lookup requests run in parallel against the same abort signal.
 */
export async function fetchArtistCatalog(
  artistId: string,
  signal?: AbortSignal,
): Promise<ArtistCatalog> {
  const [songsRes, albumsRes] = await Promise.all([
    fetchLookup(artistId, 'song', signal, 24, false),
    fetchLookup(artistId, 'album', signal, 25, true),
  ]);

  const artistRow = [...songsRes.results, ...albumsRes.results].find(
    (item): item is ItunesArtistResult => item.wrapperType === 'artist',
  );
  const songs = songsRes.results
    .filter((item): item is ItunesSongResult => item.wrapperType === 'track')
    .map(mapItunesLookupTrack);

  const nameFallback = songs[0]?.artist ?? '';
  const genreFallback = songs[0]?.genre ?? '';

  return {
    artistId,
    artistName: artistRow?.artistName ?? nameFallback,
    genre: artistRow?.primaryGenreName ?? genreFallback,
    songs,
    releases: sortArtistReleases(
      albumsRes.results
        .filter((item): item is ItunesAlbumResult => item.wrapperType === 'collection')
        .map(mapItunesLookupCollection),
    ),
  };
}

/**
 * Resolve an iTunes artistId from a bare name (Deezer related artists carry
 * no iTunes id). Only accepts an equivalent name match — never falls back to
 * the first result, so a mismatch can never load the wrong artist's catalog.
 * Returns null when nothing matches.
 */
export async function resolveItunesArtistByName(
  name: string,
  signal?: AbortSignal,
): Promise<{ artistId: string; name: string } | null> {
  if (!name.trim()) return null;
  const results = await searchItunesArtists(name, signal);
  if (results.length === 0) return null;

  const best = results.find((row) => isArtistNameEquivalent(name, row.title)) ?? null;
  if (!best) return null;
  return { artistId: best.id, name: best.title };
}

interface DeezerSearchResponse {
  data?: DeezerArtistCandidate[];
  total?: number;
}

interface DeezerRelatedResponse {
  data?: DeezerArtistCandidate[];
}

const relatedPortrait = (candidate: DeezerArtistCandidate): string | undefined =>
  candidate.picture_xl ?? candidate.picture_big ?? candidate.picture_medium ?? undefined;

function mapRelatedArtist(candidate: DeezerArtistCandidate): DeezerRelatedArtist {
  return { id: candidate.id, name: candidate.name, image: relatedPortrait(candidate) };
}

/**
 * Deezer portrait + fan count + related artists ("Fans Also Like").
 * Fails open to null on any error, timeout, or name mismatch — the caller
 * renders the page from iTunes alone. Never throws for missing data; only
 * rethrows aborts so React Query can tell cancellation from failure.
 */
export async function fetchDeezerArtistEnrichment(
  artistName: string,
  signal?: AbortSignal,
): Promise<ArtistEnrichment | null> {
  if (!artistName.trim()) return null;

  // Merge the query signal with an internal timeout without AbortSignal.any
  // (not available on all React Native runtimes).
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEEZER_TIMEOUT_MS);
  const onParentAbort = () => controller.abort();
  signal?.addEventListener('abort', onParentAbort);

  try {
    const searchRes = await fetch(
      `${DEEZER_API_URL}/search/artist?q=${encodeURIComponent(artistName)}&limit=5`,
      { signal: controller.signal },
    );
    if (!searchRes.ok) return null;
    const search = (await searchRes.json()) as DeezerSearchResponse;

    const matched = matchDeezerArtist(artistName, search.data ?? []);
    if (!matched) return null;

    let relatedArtists: DeezerRelatedArtist[] = [];
    try {
      const relatedRes = await fetch(`${DEEZER_API_URL}/artist/${matched.id}/related?limit=12`, {
        signal: controller.signal,
      });
      if (relatedRes.ok) {
        const related = (await relatedRes.json()) as DeezerRelatedResponse;
        relatedArtists = (related.data ?? [])
          .filter((c) => c.id !== matched.id)
          .map(mapRelatedArtist);
      }
    } catch (error) {
      // A parent abort is cancellation, not failure — let it propagate. Any
      // other related-fetch failure still leaves a usable portrait + fans.
      if (signal?.aborted) throw error;
    }

    return {
      portraitUrl: matched.picture_xl ?? matched.picture_big ?? null,
      fanCount: matched.nb_fan ?? null,
      relatedArtists,
    };
  } catch (error) {
    // Parent aborts propagate so React Query sees cancellation; the internal
    // timeout and every other failure resolve to null (fail open).
    if (signal?.aborted) throw error;
    return null;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onParentAbort);
  }
}
