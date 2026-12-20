export type ItunesResultType = "song" | "artist" | "album" | "playlist";

export interface BaseItunesResult {
  wrapperType: string;
  kind?: string;
  artistId: number;
  artistName: string;
}

export interface ItunesSongResult extends BaseItunesResult {
  wrapperType: "track";
  kind: "song";
  trackId: number;
  trackName: string;
  collectionName: string;
  previewUrl: string;
  artworkUrl100: string;
  releaseDate: string;
  trackTimeMillis: number;
  primaryGenreName: string;
}

export interface ItunesArtistResult extends BaseItunesResult {
  wrapperType: "artist";
  artistType?: string;
  primaryGenreName?: string;
  artworkUrl100?: string;
}

export interface ItunesAlbumResult extends BaseItunesResult {
  wrapperType: "collection";
  collectionId: number;
  collectionName: string;
  artistName: string;
  artworkUrl100?: string;
  releaseDate?: string;
  primaryGenreName?: string;
  trackCount?: number;
}

/** Which iTunes entity the Search screen is querying. YTM only returns songs. */
export type SearchEntity = "song" | "album" | "artist";

export interface CleanedSearchResult {
  id: string;
  title: string;
  artist: string;
  album: string;
  artwork: string | undefined;
  preview: string;
  duration: string;
  year: string;
  genre: string;
  type: ItunesResultType;
  /** Exact duration in seconds when the source provided one. Absent on rows persisted before this field existed. */
  durationSec?: number;
  /** Which backend produced this row. Undefined means iTunes (the historical default). */
  source?: 'itunes' | 'ytm' | 'deezer';
  /** YouTube video id. Set on 'ytm' rows (where it equals `id`); absent on iTunes rows. */
  youtubeId?: string;
}
