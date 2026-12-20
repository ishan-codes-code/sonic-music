import { useQuery } from '@tanstack/react-query';
import {
  fetchArtistCatalog,
  fetchDeezerArtistEnrichment,
  resolveItunesArtistByName,
} from '../api/artist.api';
import { normalizeArtistName } from '../utils/artistHelpers';

// 30 minutes: iTunes Lookup is rate-limited, and catalogs barely change.
const ARTIST_STALE_TIME = 1000 * 60 * 30;

/** Route id used when navigation carries a name but no iTunes artistId. */
export const RESOLVE_ARTIST_ID = 'resolve';

/**
 * The artist's iTunes catalog (Top Songs + Discography). When `id` is
 * 'resolve' (a Deezer-sourced related artist), the iTunes artistId is
 * resolved from `name` first; an unresolvable name surfaces as an error the
 * screen renders as an empty state with Back.
 */
export const useArtistCatalog = (id: string, name?: string) =>
  useQuery({
    queryKey: ['artist', 'catalog', id, name ?? null],
    queryFn: async ({ signal }) => {
      if (id !== RESOLVE_ARTIST_ID) {
        return fetchArtistCatalog(id, signal);
      }
      const resolved = await resolveItunesArtistByName(name ?? '', signal);
      if (!resolved) {
        throw new Error(`Couldn't find "${name ?? 'this artist'}" on iTunes.`);
      }
      return fetchArtistCatalog(resolved.artistId, signal);
    },
    staleTime: ARTIST_STALE_TIME,
  });

/**
 * Deezer portrait + fan count + related artists. Fully independent from the
 * catalog query (never retried, fails open to null) so Top Songs and
 * Discography render the moment iTunes finishes.
 */
export const useArtistEnrichment = (artistName: string) => {
  const normalizedName = artistName.trim() ? normalizeArtistName(artistName) : '';

  return useQuery({
    queryKey: ['artist', 'enrichment', normalizedName],
    queryFn: ({ signal }) => fetchDeezerArtistEnrichment(artistName, signal),
    enabled: normalizedName.length > 0,
    staleTime: ARTIST_STALE_TIME,
    retry: false,
  });
};
