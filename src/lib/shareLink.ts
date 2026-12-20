// --------------------------------------------------------------------------
// Link-only sharing: the payload is the link and nothing else, so receiving
// apps render the link preview card instead of plain text.
//
// Platform split (React Native `Share`):
// - Android ignores a `url` field, so the link travels as `message`.
// - iOS must NOT receive both `message` and `url` (the link would appear
//   twice); it gets `url` only.
// `title` is the shared item's own name (song/playlist/album), never the
// app name.
//
// The payload builder is pure and this module imports nothing at the top
// level, so the node:test suite beside it can load it directly
// (`react-native` itself is not loadable under node). `shareLinkOnly`
// resolves `Platform`/`Share` lazily — the same lazy-import pattern used
// for cycle-prone modules elsewhere — and accepts injected deps so tests
// can mock the platform OS and the share call.
// --------------------------------------------------------------------------

export interface ShareLinkInput {
  url: string;
  title?: string;
}

export type ShareLinkPayload =
  | { message: string; title?: string }
  | { url: string; title?: string };

export interface ShareLinkDeps {
  /** Mock seam for `Platform.OS` (tests only). */
  platformOS?: string;
  /** Mock seam for `Share.share` (tests only). */
  share?: (payload: ShareLinkPayload) => Promise<unknown>;
}

/** Build the per-platform share payload for a link-only share. */
export function buildShareLinkPayload(
  { url, title }: ShareLinkInput,
  platformOS: string,
): ShareLinkPayload {
  if (platformOS === 'android') {
    return title ? { message: url, title } : { message: url };
  }
  return title ? { url, title } : { url };
}

/**
 * Open the native share sheet with the link only (plus the item's title).
 * Replaces hand-built `{ title: 'Sonic', message: '…on Sonic 🎵\n<url>', url }`
 * payloads at every share call site.
 */
export async function shareLinkOnly(
  input: ShareLinkInput,
  deps: ShareLinkDeps = {},
): Promise<unknown> {
  const platformOS =
    deps.platformOS ?? (await import('react-native')).Platform.OS;
  const share: (payload: ShareLinkPayload) => Promise<unknown> =
    deps.share ??
    (async (payload) => (await import('react-native')).Share.share(payload));
  return share(buildShareLinkPayload(input, platformOS));
}
