import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/apiClient';
import {
  deleteAdminSong,
  filterAdminSongs,
  getAdminSongs,
  invalidateAdminSongCaches,
  removeAdminSongFromList,
  sortAdminSongs,
  type AdminSongEntry,
  type AdminSongSort,
  type AdminSongsList,
} from '../api/adminSongsApi';

export type AdminSongsLoadPhase = 'loading' | 'ready' | 'load-error';

export interface AdminSongsLoadError {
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

export interface AdminSongsDeleteFeedback {
  kind: 'error' | 'info';
  message: string;
}

/**
 * Admin Manage Songs state (Settings → Manage Songs, admins only).
 *
 * Loads GET /admin/songs on every mount (the root-stack route unmounts on
 * leave, so visits never reuse a list) and on pull-to-refresh. The list lives
 * in memory only — never in React Query, never on disk — so a load or refresh
 * failure clears it and shows an error with Retry instead of stale rows.
 *
 * Search and sort run locally over the loaded list. Deletes run one at a
 * time behind a confirmation, with row progress and repeat-tap guards;
 * refresh is blocked during a delete so an older list can't resurrect the
 * row. Leaving is always allowed: late results are ignored, except the cache
 * invalidation on delete success / unknown result, which still runs.
 */
export function useAdminSongs() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [loadPhase, setLoadPhase] = useState<AdminSongsLoadPhase>('loading');
  const [loadError, setLoadError] = useState<AdminSongsLoadError | null>(null);
  const [list, setList] = useState<AdminSongsList | null>(null);

  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<AdminSongSort>('largest');
  const [refreshing, setRefreshing] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<AdminSongEntry | null>(
    null,
  );
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteFeedback, setDeleteFeedback] =
    useState<AdminSongsDeleteFeedback | null>(null);

  // Stale-async guards: results landing after unmount or a newer load are
  // ignored. deletingRef mirrors deletingId for synchronous repeat-tap
  // guards in the same tick as a confirm press.
  const attemptRef = useRef(0);
  const mountedRef = useRef(true);
  const deletingRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    deletingRef.current = deletingId !== null;
  }, [deletingId]);

  async function load(isRefresh: boolean): Promise<boolean> {
    const attempt = ++attemptRef.current;
    const isCurrent = () =>
      mountedRef.current && attempt === attemptRef.current;
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoadPhase('loading');
    }
    setLoadError(null);
    setDeleteFeedback(null);
    const result = await getAdminSongs(apiClient);
    if (!isCurrent()) return false;
    if (isRefresh) {
      setRefreshing(false);
    }
    if (!result.ok) {
      // Failures never leave a stale or partial list behind.
      setList(null);
      setPendingDelete(null);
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
    setList(result.list);
    setLoadPhase('ready');
    return true;
  }

  useEffect(() => {
    void load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function refresh() {
    // Blocked during a delete: an older list must never bring the row back.
    // Also blocked while the initial load or another refresh is in flight.
    if (deletingRef.current || refreshing || loadPhase === 'loading') return;
    void load(true);
  }

  function retry() {
    if (deletingRef.current || refreshing || loadPhase === 'loading') return;
    void load(false);
  }

  const visibleSongs = useMemo<AdminSongEntry[]>(() => {
    if (!list) return [];
    return sortAdminSongs(filterAdminSongs(list.songs, query), sort);
  }, [list, query, sort]);

  function requestDelete(song: AdminSongEntry) {
    if (deletingRef.current || refreshing || loadPhase !== 'ready') return;
    setDeleteFeedback(null);
    setPendingDelete(song);
  }

  function cancelDelete() {
    if (deletingRef.current) return;
    setPendingDelete(null);
  }

  function confirmDelete() {
    if (deletingRef.current) return;
    const target = pendingDelete;
    if (!target || loadPhase !== 'ready') return;
    setPendingDelete(null);
    setDeleteFeedback(null);
    deletingRef.current = true;
    setDeletingId(target.youtubeId);
    void runDelete(target.youtubeId);
  }

  async function runDelete(youtubeId: string) {
    const result = await deleteAdminSong(apiClient, youtubeId);
    const mounted = mountedRef.current;

    if (result.ok) {
      // Invalidation runs even after leave: the caches are global, not tied
      // to this mount. Playback is untouched (keeps playing, queue kept).
      invalidateAdminSongCaches(queryClient);
      if (!mounted) return;
      setList((prev) =>
        prev ? removeAdminSongFromList(prev, result.youtubeId) : prev,
      );
      deletingRef.current = false;
      setDeletingId(null);
      return;
    }

    if (result.code === 'timeout' || result.code === 'unreachable') {
      // Unknown result: never resend. Invalidate (even after leave) and, when
      // still mounted, reload so the list shows server truth.
      invalidateAdminSongCaches(queryClient);
      if (!mounted) return;
      deletingRef.current = false;
      setDeletingId(null);
      const reloaded = await load(false);
      if (reloaded && mountedRef.current) {
        setDeleteFeedback({
          kind: 'info',
          message:
            'The delete could not be confirmed, so the list was reloaded. If the song is still there, you can try again.',
        });
      }
      return;
    }

    if (result.code === 'forbidden') {
      // Demoted mid-session: remove the list and say admin access is needed.
      if (!mounted) return;
      deletingRef.current = false;
      setDeletingId(null);
      setList(null);
      setPendingDelete(null);
      setLoadError({
        kind: 'forbidden',
        message: result.message,
        retryable: false,
      });
      setLoadPhase('load-error');
      return;
    }

    // All other failures keep the row: invalid id, session invalid, outdated
    // backend, downloading conflict, rate limit, storage failure, unexpected.
    if (!mounted) return;
    deletingRef.current = false;
    setDeletingId(null);
    setDeleteFeedback({ kind: 'error', message: result.message });
  }

  function setQueryText(next: string) {
    setQuery(next);
  }

  function setSortMode(next: AdminSongSort) {
    setSort(next);
  }

  function leave() {
    // Leaving is always allowed, even mid-delete.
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
    list,
    query,
    setQuery: setQueryText,
    sort,
    setSort: setSortMode,
    refreshing,
    refresh,
    visibleSongs,
    pendingDelete,
    requestDelete,
    cancelDelete,
    confirmDelete,
    deletingId,
    deleteFeedback,
    leave,
  };
}
