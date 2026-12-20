import { toastImperative } from "@/features/Toast/utils/toastSingleton";
import { shareLinkOnly } from "@/lib/shareLink";
import { buildShareUrl, isValidShareId, type ShareTarget } from "./shareLink";

/**
 * Share a song link via the native share sheet.
 *
 * Takes a validated share target (see `pickShareIdentity()` in
 * `./shareLink`): links carry an EXTERNAL id only, never the backend's
 * internal UUID:
 *   {SHARE_LINK_BASE}/song/{ytId}?source=ytm&it={itunesId} (both known)
 *   {SHARE_LINK_BASE}/song/{ytId}?source=ytm (youtubeId only)
 *   {SHARE_LINK_BASE}/song/{itunesId}?source=itunes (iTunes id only)
 *
 * The `source` flag tells the deep-link resolver how to resolve the id:
 * an iTunes lookup for `itunes`, a YouTube Music search match for `ytm`.
 * `it` is preview-only metadata for the web page; the app ignores it.
 */
export async function shareSong({ source, id, itunesId, trackName }: ShareTarget) {
  if (!isValidShareId(source, id)) {
    toastImperative.show({
      type: "error",
      text1: "Invalid song link",
      visibilityTime: 4000,
    });
    return;
  }
  try {
    const url = buildShareUrl(source, id, itunesId);
    await shareLinkOnly({ url, title: trackName });
  } catch (error) {
    toastImperative.show({
      type: "error",
      text1: "Something went wrong",
      visibilityTime: 4000,
    });
  }
}
