// List-size artwork URLs: rows render at 48pt, so the full-size originals
// only cost decode memory and cache misses. Both the row and the options
// drawer request the same size so the drawer hits the warmed cache.
// Pure and unit-tested.

const DEFAULT_PX = 192;

export function getListArtworkUrl(
  url: string | undefined,
  px: number = DEFAULT_PX,
): string | undefined {
  if (!url) return undefined;

  // YouTube Music (lh3): =w540-h540 style params.
  if (/=w\d+-h\d+/.test(url)) {
    return url.replace(/=w\d+-h\d+/, `=w${px}-h${px}`);
  }

  // iTunes: 600x600bb style tokens (see upgradeArtwork). Only shrink when
  // the requested size is actually smaller than what's in the URL.
  const match = url.match(/(\d+)x(\d+)bb/);
  if (match && Math.max(Number(match[1]), Number(match[2])) > px) {
    return url.replace(/\d+x\d+bb/, `${px}x${px}bb`);
  }

  return url;
}
