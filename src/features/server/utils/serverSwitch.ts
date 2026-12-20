import { useAuthStore } from '@/features/auth/store/authStore';
import { tokenStorage } from '@/features/auth/utils/tokenStorage';
import { resetPlaybackRecovery } from '@/features/playback/components/PlaybackSync';
import { setProgressSyncToken } from '@/features/playback/hooks/useProgressSyncAuth';
import { recreatePlayer } from '@/features/playback/services/playerSetup';
import { cancelPlaylistResolution } from '@/features/playback/services/playlistPendingService';
import { cancelJobSession } from '@/features/playback/services/pollingResolver';
import {
  cancelSmartQueueWork,
  resetSmartQueueRadio,
} from '@/features/playback/services/smartQueueService';
import {
  cancelListQueueWork,
  resetListQueue,
} from '@/features/playback/services/listQueueService';
import type { QueryClient } from '@tanstack/react-query';
import { clearAllHomeSections } from '@/features/home/utils/homeSectionStorage';
import { useServerStore } from '../store/serverStore';
import { invalidateSession } from './sessionGeneration';

export interface ServerSwitchDeps {
  queryClient: QueryClient;
  stopPlayback: () => void;
}

/**
 * Sequenced, retry-safe reset (ADR 0002): invalidate old-server work, stop playback,
 * clear session state, persist + apply the new server, re-point the player.
 *
 * Used by both switch entry points (`useServerSwitch` confirm step and the
 * Login → Server Setup review path) so there is exactly one reset sequence.
 * Every step is idempotent, so a failure can be retried safely. Callers pass
 * the React-bound deps (`useQueryClient()`, `usePlayer().stop`).
 *
 * @param serverUrl validated + normalized new server URL.
 * @param opts.setupPending forwarded to `setServer()` so the commit carries
 *   the fresh `/health` setup flag (Login review path switching to an
 *   unconfigured server). Defaults to false (ready backends).
 */
export async function performServerSwitch(
  serverUrl: string,
  deps: ServerSwitchDeps,
  opts?: { setupPending?: boolean },
): Promise<void> {
  // 1. Invalidate old-server work synchronously, before the first await,
  //    so nothing in flight can land once the switch begins (poll loops
  //    throw a filtered cancellation error; radio/recovery check theirs;
  //    in-flight token refreshes see the bumped session generation and skip
  //    every write to the new session).
  invalidateSession();
  // Paired polling cancel + job-registry clear (the same helper stop()
  // uses on sign-out, so the pairing cannot drift between resets). Search
  // recents are cleared by AuthGuard when resetAuth() in step 5 flips the
  // status to unauthenticated.
  cancelJobSession();
  cancelPlaylistResolution();
  cancelSmartQueueWork();
  resetSmartQueueRadio();
  cancelListQueueWork();
  resetListQueue();
  resetPlaybackRecovery();

  // 2. Stop playback via the same path AuthGuard uses on logout
  //    (native stop + queue clear + playback store reset incl. trackMap).
  //    RNTP v5 stop()/clear() are synchronous, so teardown dispatches in
  //    order; the await sequences it before the reset steps below.
  await deps.stopPlayback();

  // 3. Clear the native progress-sync auth header.
  await setProgressSyncToken(null);

  // 4. Drop every server-derived React Query cache entry (including the
  // persisted /home/* section copies, which are server+user scoped).
  deps.queryClient.clear();
  await clearAllHomeSections();

  // 5. End the old-server session (same sequence as the 401 interceptor).
  await tokenStorage.clearTokens();
  useAuthStore.getState().resetAuth();

  // 6. Persist + apply the new server only now that nothing old remains.
  await useServerStore.getState().setServer(serverUrl, opts);

  // 7. Re-point the native player (incl. the baked progress-sync URL) at
  //    the new server. Best-effort: a failure leaves the setup guard open
  //    so the next ensureSetup() retries.
  await recreatePlayer();
}
