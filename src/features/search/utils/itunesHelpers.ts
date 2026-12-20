import type { CleanedSearchResult, ItunesAlbumResult, ItunesArtistResult } from '../types';

export const formatDuration = (ms: number): string => {
  if (!ms) return '0:00';
  const mins = Math.floor(ms / 60000);
  const secs = Math.floor((ms % 60000) / 1000);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

export const upgradeArtwork = (url?: string): string | undefined => {
  if (!url) return undefined;
  return url.replace('100x100bb', '600x600bb');
};

export const extractYear = (dateString?: string): string => {
  if (!dateString) return '';
  return new Date(dateString).getFullYear().toString();
};

export const mapItunesAlbumResult = (
  item: ItunesAlbumResult,
): CleanedSearchResult => ({
  id: String(item.collectionId),
  title: item.collectionName ?? '',
  artist: item.artistName ?? '',
  album: item.collectionName ?? '',
  artwork: upgradeArtwork(item.artworkUrl100),
  preview: '',
  duration: '',
  year: extractYear(item.releaseDate),
  genre: item.primaryGenreName || '',
  type: 'album',
});

export const mapItunesArtistResult = (
  item: ItunesArtistResult,
): CleanedSearchResult => ({
  id: String(item.artistId),
  title: item.artistName ?? '',
  artist: item.artistName ?? '',
  album: '',
  artwork: upgradeArtwork(item.artworkUrl100),
  preview: '',
  duration: '',
  year: '',
  genre: item.primaryGenreName || '',
  type: 'artist',
});
