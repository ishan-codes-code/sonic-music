// --------------------------------------------------------------------------
// Pure cache-size rules for the Settings → Playback picker.
//
// The chosen size is a per-device preference persisted by
// services/cacheSizeStorage.ts; playerSetup reads it when building the
// native config. Parsing lives here (no RN imports) so the node:test suite
// beside this file can pin it: missing or invalid stored values always
// resolve to the default instead of failing player setup.
// --------------------------------------------------------------------------

const MB = 1024 * 1024;
const GB = 1024 * MB;

export const CACHE_SIZE_OPTIONS = [
  200 * MB,
  500 * MB,
  1 * GB,
  2 * GB,
] as const;

export type CacheSizeBytes = (typeof CACHE_SIZE_OPTIONS)[number];

export const DEFAULT_CACHE_SIZE_BYTES: CacheSizeBytes = CACHE_SIZE_OPTIONS[0];

/**
 * Parses a persisted cache-size value. Only the exact picker options (as
 * decimal byte strings, surrounding whitespace tolerated) are valid;
 * missing, malformed or off-list values resolve to the default.
 */
export function parseCacheSizeBytes(
  raw: string | null | undefined,
): CacheSizeBytes {
  if (raw == null) return DEFAULT_CACHE_SIZE_BYTES;
  const trimmed = raw.trim();
  if (trimmed === '') return DEFAULT_CACHE_SIZE_BYTES;
  const value = Number(trimmed);
  if (!Number.isInteger(value)) return DEFAULT_CACHE_SIZE_BYTES;
  return (CACHE_SIZE_OPTIONS as readonly number[]).includes(value)
    ? (value as CacheSizeBytes)
    : DEFAULT_CACHE_SIZE_BYTES;
}

/** Display label for a picker option, e.g. "200 MB" / "1 GB". */
export function formatCacheSize(bytes: number): string {
  if (bytes >= GB) {
    const gb = bytes / GB;
    return `${Number.isInteger(gb) ? gb : gb.toFixed(1)} GB`;
  }
  const mb = bytes / MB;
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}
