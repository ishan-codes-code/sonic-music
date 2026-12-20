import { playlistSystemRedirect } from '@/features/library/utils/playlistShareLink';
import {
  extractDeepLinkTarget,
  setPendingDeepLinkTarget,
} from '@/lib/deepLinkTarget';

/**
 * Map playlist system links onto the shared-preview route: sonic://
 * custom-scheme links (`sonic://playlist/<id>`) and bare /playlist/<id>
 * paths redirect to /p/<id>. Every other path passes through unchanged —
 * https /p/ links already route directly via the intent filter. Never
 * throws (errors here may crash the app — see the expo-router
 * `redirectSystemPath` contract).
 *
 * Side effect: /p/<id> and /song/<id> targets (initial and warm links alike)
 * are recorded as the pending deep-link target, so the AuthGuard's boot and
 * post-login redirects land on the link instead of /home (see
 * `consumePendingTarget` in setupNavigation.ts). Anything else records
 * nothing and never clears a pending target.
 */
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string {
  try {
    const target = extractDeepLinkTarget(path);
    if (target) {
      setPendingDeepLinkTarget(target);
    }
    return playlistSystemRedirect(path) ?? path;
  } catch {
    return path;
  }
}
