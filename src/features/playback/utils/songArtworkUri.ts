/**
 * Single source of truth for a song's display artwork URL: the backend
 * image, else the YouTube thumbnail for the YouTube id, else null.
 *
 * The miniplayer, the full player, and the color prewarm all resolve through
 * here because the artwork-color cache is keyed by exact URL — one rule, one
 * key, one extraction per song. (The native queue item's artworkUrl is a
 * DIFFERENT URL — maxresdefault — so cache lookups must never use it.)
 */
export function songArtworkUri(
  song: { image?: string | null; youtubeId?: string | null } | null | undefined,
): string | null {
  if (!song) return null;
  return (
    song.image ??
    (song.youtubeId
      ? `https://img.youtube.com/vi/${song.youtubeId}/hqdefault.jpg`
      : null)
  );
}
