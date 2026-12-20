import { toastImperative } from "@/features/Toast/utils/toastSingleton";
import { useServerStore } from "@/features/server/store/serverStore";
import { shareLinkOnly } from "@/lib/shareLink";
import {
  buildPlaylistShareUrl,
  isValidPlaylistShareId,
} from "./playlistShareLink";

/**
 * Share a published playlist link via the native share sheet.
 *
 * Takes the playlist's `shareId` (from the playlist object or the publish
 * PATCH response — never the backend UUID):
 *   {SHARE_LINK_BASE}/p/<shareId>?issuer=<issuing server URL>
 * The issuer is the currently configured server (the one that issued the
 * shareId): preview/save resolve against the recipient's configured
 * server, so the link binds itself to its deployment.
 */
export async function sharePlaylist({
  shareId,
  name,
}: {
  shareId: string;
  name: string;
}) {
  if (!isValidPlaylistShareId(shareId)) {
    toastImperative.show({
      type: "error",
      text1: "Invalid playlist link",
      visibilityTime: 4000,
    });
    return;
  }
  try {
    const url = buildPlaylistShareUrl(
      shareId,
      useServerStore.getState().serverUrl,
    );
    await shareLinkOnly({ url, title: name });
  } catch {
    toastImperative.show({
      type: "error",
      text1: "Something went wrong",
      visibilityTime: 4000,
    });
  }
}
