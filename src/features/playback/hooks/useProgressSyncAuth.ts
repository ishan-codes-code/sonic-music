import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import TrackPlayer from '@rntp/player';
import { ensureHistoryToken } from '@/features/auth/utils/historyToken';

/**
 * Pushes the given token into the native TrackPlayer's progressSync headers.
 * Pass null/undefined to clear the header (on logout).
 */
export async function setProgressSyncToken(token?: string | null) {
  try {
    if (token) {
      TrackPlayer.updateProgressSyncHeaders({ Authorization: `Bearer ${token}` });
    } else {
      TrackPlayer.updateProgressSyncHeaders({});
    }
  } catch (error) {
    console.error('[progressSyncAuth] Failed to update progressSync headers:', error);
  }
}

/**
 * React hook to manage native progressSync authentication state.
 * Should be mounted when the user is authenticated (e.g., in PlaybackSync).
 *
 * The header carries the long-lived history token (see historyToken.ts),
 * not the 15-minute access token, so background progress sync survives with
 * no app interaction. Mount covers after-login + app-start-signed-in; the
 * foreground listener re-checks (missing or < 7 days to expiry triggers a
 * silent fetch, otherwise the header is just re-asserted).
 *
 * NOTE: there is deliberately no unauthenticated cleanup effect here — this
 * hook unmounts with the authenticated tree before such an effect could run.
 * Session ends clear the header directly from the auth store (resetAuth,
 * logout, checkAuth failure) and the server switch.
 */
export function useProgressSyncAuth() {
  // 1. Initial mount — fetch when needed, then push the resolved header
  useEffect(() => {
    void ensureHistoryToken();
  }, []);

  // 2. Foreground — same check (a fetch only runs when needed)
  const appState = useRef(AppState.currentState);
  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        if (
          appState.current.match(/inactive|background/) &&
          nextState === 'active'
        ) {
          void ensureHistoryToken();
        }
        appState.current = nextState;
      },
    );

    return () => subscription.remove();
  }, []);
}
