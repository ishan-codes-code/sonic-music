// --------------------------------------------------------------------------
// Pure Library layout rules.
//
// The grid/list choice is a per-device preference persisted by
// store/libraryLayoutStore.ts (@sonic_library_layout). Parsing lives here
// (no RN imports) so the node:test suite beside this file can pin it:
// missing or invalid stored values always resolve to the default instead
// of breaking the Library screen.
// --------------------------------------------------------------------------

export type LibraryLayout = 'grid' | 'list';

export const DEFAULT_LIBRARY_LAYOUT: LibraryLayout = 'grid';

/**
 * Parses a persisted layout value. Only the exact stored strings are
 * valid (surrounding whitespace tolerated); missing, malformed or
 * unknown values resolve to the default ('grid').
 */
export function parseLibraryLayout(
  raw: string | null | undefined,
): LibraryLayout {
  if (raw == null) return DEFAULT_LIBRARY_LAYOUT;
  return raw.trim() === 'list' ? 'list' : DEFAULT_LIBRARY_LAYOUT;
}

/** The layout a toggle press switches to. */
export function toggleLibraryLayout(layout: LibraryLayout): LibraryLayout {
  return layout === 'grid' ? 'list' : 'grid';
}
