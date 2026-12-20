import type { CleanedSearchResult } from '@/features/search/types';

/** Album vs EP vs Single classification for a discography release. */
export type ReleaseKind = 'album' | 'ep' | 'single';

/** One iTunes Lookup `collection` mapped for the discography rail. */
export interface ArtistRelease {
  id: string;
  title: string;
  artwork: string | undefined;
  releaseDate: string | undefined;
  year: string;
  genre: string;
  kind: ReleaseKind;
  trackCount: number | undefined;
}

/** The iTunes Lookup catalog backing Top Songs + Discography. */
export interface ArtistCatalog {
  artistId: string;
  artistName: string;
  genre: string;
  songs: CleanedSearchResult[];
  releases: ArtistRelease[];
}

/** One item of Deezer `GET /search/artist` (only the fields we read). */
export interface DeezerArtistCandidate {
  id: number;
  name: string;
  picture?: string;
  picture_small?: string;
  picture_medium?: string;
  picture_big?: string;
  picture_xl?: string;
  nb_fan?: number;
}

/** One item of Deezer `GET /artist/:id/related`, mapped for Fans Also Like. */
export interface DeezerRelatedArtist {
  id: number;
  name: string;
  image: string | undefined;
}

/** Deezer enrichment: portrait + fans + related. Null when Deezer misses. */
export interface ArtistEnrichment {
  portraitUrl: string | null;
  fanCount: number | null;
  relatedArtists: DeezerRelatedArtist[];
}
