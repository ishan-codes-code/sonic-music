import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { apiClient } from '@/api/apiClient';
import { useAuthStore } from '@/features/auth/store/authStore';
import { getSessionGeneration } from '../utils/sessionGeneration';
import { useServerStore } from '../store/serverStore';
import {
  getAdminUsers,
  memberAdminUsers,
  pendingAdminUserCount,
  pendingAdminUsers,
  performAdminUserAction,
  type AdminUserAction,
  type AdminUserEntry,
} from '../api/adminUsersApi';

export type AdminUsersLoadPhase = 'loading' | 'ready' | 'load-error';

export type AdminUsersTab = 'pending' | 'members';

export interface AdminUsersLoadError {
  kind:
    | 'unauthorized'
    | 'forbidden'
    | 'outdated'
    | 'unavailable'
    | 'unreachable'
    | 'timeout'
    | 'unexpected';
  message: string;
  retryable: boolean;
}

export interface AdminUsersActionFeedback {
  kind: 'success' | 'error';
  message: string;
}

export interface PendingAdminUserAction {
  user: AdminUserEntry;
  action: Exclude<AdminUserAction, 'approve'>;
}

/**
 * Admin Users state (Settings → Users, admins only).
 *
 * Loads GET /admin/users on every mount (the root-stack route unmounts on
 * leave, so visits never reuse a list) and on pull-to-refresh. The list lives
 * in memory only — never in React Query, never on disk — so a load or refresh
 * failure clears it and shows an error with Retry instead of stale rows.
 *
 * Approve runs immediately; reject / make-admin / remove-admin run behind a
 * confirmation. Actions run one at a time with repeat-tap guards, refresh and
 * retry stay blocked until the list is fresh again, and EVERY action refetches
 * the list — success or failure — so the screen always shows server truth.
 * Action results render inline (the interceptor shows no toast for these
 * endpoints), each exactly once. A 403 drops into an "Admin access required"
 * state and quietly refreshes the current user (demotion handling). Leaving
 * is always allowed: late results are ignored.
 */
export function useAdminUsers() {
  const router = useRouter();
  const currentUserId = useAuthStore((s) => s.user?.id ?? null);

  const [loadPhase, setLoadPhase] = useState<AdminUsersLoadPhase>('loading');
  const [loadError, setLoadError] = useState<AdminUsersLoadError | null>(null);
  const [users, setUsers] = useState<AdminUserEntry[] | null>(null);

  const [tab, setTab] = useState<AdminUsersTab>('pending');
  const [refreshing, setRefreshing] = useState(false);

  const [pendingAction, setPendingAction] =
    useState<PendingAdminUserAction | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<AdminUsersActionFeedback | null>(
    null,
  );

  // Stale-async guards: results landing after unmount, a newer load, or a
  // session/server change are ignored. actingRef mirrors actingId for
  // synchronous repeat-tap guards in the same tick as a confirm press.
  const attemptRef = useRef(0);
  const mountedRef = useRef(true);
  const actingRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    actingRef.current = actingId !== null;
  }, [actingId]);

  async function load(isRefresh: boolean): Promise<boolean> {
    const attempt = ++attemptRef.current;
    const loadGeneration = getSessionGeneration();
    const loadServerUrl = useServerStore.getState().serverUrl;
    const isCurrent = () =>
      mountedRef.current &&
      attempt === attemptRef.current &&
      getSessionGeneration() === loadGeneration &&
      useServerStore.getState().serverUrl === loadServerUrl;
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoadPhase('loading');
    }
    setLoadError(null);
    setFeedback(null);
    const result = await getAdminUsers(apiClient);
    if (!isCurrent()) return false;
    if (isRefresh) {
      setRefreshing(false);
    }
    if (!result.ok) {
      // Failures never leave a stale or partial list behind.
      if (result.code === 'forbidden') {
        // Possibly demoted: re-read the role so Settings drops admin rows.
        void useAuthStore.getState().refreshUser();
      }
      setUsers(null);
      setPendingAction(null);
      setLoadError({
        kind: result.code,
        message: result.message,
        retryable:
          result.code === 'unreachable' ||
          result.code === 'timeout' ||
          result.code === 'unavailable' ||
          result.code === 'unexpected',
      });
      setLoadPhase('load-error');
      return false;
    }
    setUsers(result.users);
    setLoadPhase('ready');
    return true;
  }

  // Mount-only load: the exhaustive-deps rule stays silent here (same as the
  // songs hook), so no disable directive — an unused one would warn.
  useEffect(() => {
    void load(false);
  }, []);

  function refresh() {
    // Blocked while an action (or its refetch) is in flight: an older list
    // must never overwrite the fresh one. Also blocked while the initial load
    // or another refresh is in flight.
    if (actingRef.current || refreshing || loadPhase === 'loading') return;
    void load(true);
  }

  function retry() {
    if (actingRef.current || refreshing || loadPhase === 'loading') return;
    void load(false);
  }

  const pending = useMemo<AdminUserEntry[]>(
    () => (users ? pendingAdminUsers(users) : []),
    [users],
  );
  const members = useMemo<AdminUserEntry[]>(
    () => (users ? memberAdminUsers(users) : []),
    [users],
  );
  const pendingCount = users ? pendingAdminUserCount(users) : 0;
  const visibleUsers = tab === 'pending' ? pending : members;

  function releaseActing() {
    actingRef.current = false;
    setActingId(null);
  }

  function requestAction(
    user: AdminUserEntry,
    action: AdminUserAction,
  ) {
    if (actingRef.current || refreshing || loadPhase !== 'ready') return;
    if (action === 'approve') {
      // Approve needs no confirmation: run immediately, guarded.
      setFeedback(null);
      actingRef.current = true;
      setActingId(user.id);
      void runAction(user, action);
      return;
    }
    setFeedback(null);
    setPendingAction({ user, action });
  }

  function cancelAction() {
    if (actingRef.current) return;
    setPendingAction(null);
  }

  function confirmAction() {
    if (actingRef.current) return;
    const target = pendingAction;
    if (!target || loadPhase !== 'ready') return;
    setPendingAction(null);
    setFeedback(null);
    actingRef.current = true;
    setActingId(target.user.id);
    void runAction(target.user, target.action);
  }

  async function runAction(user: AdminUserEntry, action: AdminUserAction) {
    const actionGeneration = getSessionGeneration();
    const actionServerUrl = useServerStore.getState().serverUrl;
    const isFresh = () =>
      getSessionGeneration() === actionGeneration &&
      useServerStore.getState().serverUrl === actionServerUrl;
    const result = await performAdminUserAction(apiClient, user.id, action);
    if (!mountedRef.current) return;
    if (!isFresh()) {
      // The session/server moved on mid-action: drop this result and reload
      // fresh instead of showing one server's answer on another's list.
      releaseActing();
      void load(false);
      return;
    }
    if (!result.ok && result.code === 'forbidden') {
      // Demoted mid-session: re-read the role now; the refetch below lands
      // the "Admin access required" state.
      void useAuthStore.getState().refreshUser();
    }
    // Every action refetches — success or failure — so the list always shows
    // server truth. Acting stays set through the refetch.
    const reloaded = await load(true);
    releaseActing();
    if (reloaded && mountedRef.current && isFresh()) {
      setFeedback({
        kind: result.ok ? 'success' : 'error',
        message: result.message,
      });
    }
  }

  function setTabMode(next: AdminUsersTab) {
    setTab(next);
  }

  function leave() {
    // Leaving is always allowed, even mid-action.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings');
    }
  }

  return {
    loadPhase,
    loadError,
    retry,
    users,
    tab,
    setTab: setTabMode,
    pendingCount,
    memberCount: members.length,
    refreshing,
    refresh,
    visibleUsers,
    currentUserId,
    pendingAction,
    requestAction,
    cancelAction,
    confirmAction,
    actingId,
    feedback,
    leave,
  };
}
