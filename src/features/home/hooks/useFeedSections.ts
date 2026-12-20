import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/store/authStore';
import { useServerStore } from '@/features/server/store/serverStore';
import { fetchTopSongs, fetchTopAlbums, fetchHomeSection } from '../api/feed.api';
import { restoreStoredHomeSection } from '../utils/homeFeed';
import { loadHomeSection, persistHomeSection } from '../utils/homeSectionStorage';
import type { HomeSectionId } from '../types';

// ─── Stale time: 10 min — charts and personalised sections don't change fast ──
export const HOME_STALE_TIME = 1000 * 60 * 10;

const STALE_TIME = HOME_STALE_TIME;

// ─── Chart queries ────────────────────────────────────────────────────────────

export const useTopSongs = () =>
    useQuery({
        queryKey: ['home', 'top-songs'],
        queryFn: ({ signal }) => fetchTopSongs(signal),
        staleTime: STALE_TIME,
    });

export const useTopAlbums = () =>
    useQuery({
        queryKey: ['home', 'top-albums'],
        queryFn: ({ signal }) => fetchTopAlbums(signal),
        staleTime: STALE_TIME,
    });

// ─── Personalised home sections (GET /home/<section>) ─────────────────────────
// One hook per section so each card/row owns its loading + error state and a
// single section updating never re-renders its siblings. Query keys are the
// shared contract with the mix CollectionScreen, which reads the same entry.
//
// Each response is also persisted in AsyncStorage under a server+user key:
// on the next launch the saved copy hydrates the query cache while the live
// refetch runs. An empty response removes the saved copy. Saved copies are
// cleared on logout and server switch (see clearAllHomeSections call sites).

function currentSectionIdentity(): { serverUrl: string; userId: string } | null {
    const serverUrl = useServerStore.getState().serverUrl;
    const userId = useAuthStore.getState().user?.id;
    if (!serverUrl || !userId) return null;
    return { serverUrl, userId };
}

export const useHomeSection = (section: HomeSectionId, enabled = true) => {
    const queryClient = useQueryClient();
    const serverUrl = useServerStore((s) => s.serverUrl);
    const userId = useAuthStore((s) => s.user?.id);

    // Hydrate the saved copy (if any) while the live fetch is in flight,
    // stamped updatedAt: 0 so it stays stale until a live fetch succeeds.
    // Never overwrites fresher network data that landed first.
    useEffect(() => {
        if (!enabled || !serverUrl || !userId) return;
        let cancelled = false;
        void loadHomeSection(serverUrl, userId, section).then((stored) => {
            if (cancelled || !stored) return;
            restoreStoredHomeSection(queryClient, section, stored);
        });
        return () => {
            cancelled = true;
        };
    }, [enabled, serverUrl, userId, section, queryClient]);

    return useQuery({
        queryKey: ['home', section],
        queryFn: async ({ signal }) => {
            const data = await fetchHomeSection(section, signal);
            const identity = currentSectionIdentity();
            if (identity) {
                void persistHomeSection(identity.serverUrl, identity.userId, section, data);
            }
            return data;
        },
        staleTime: HOME_STALE_TIME,
        enabled,
    });
};

export const useOnRepeat = () => useHomeSection('on-repeat');
export const useRediscover = () => useHomeSection('rediscover');
export const useArtistMix = () => useHomeSection('artist-mix');
export const useBecauseYouPlayed = () => useHomeSection('because-you-played');

// ─── Focus refresh ────────────────────────────────────────────────────────────

/**
 * Refetch every stale `['home', …]` query (charts included). Called when
 * Home regains focus: fresh entries (inside the 10-minute staleTime) are
 * left untouched, missing/stale ones refetch. Inactive entries are only
 * marked stale via invalidateQueries' default — refetchQueries with
 * `type: 'active'` semantics come free because observers mount the rows.
 */
export function refetchStaleHomeQueries(queryClient: QueryClient): void {
    const queries = queryClient.getQueriesData({ queryKey: ['home'] });
    for (const [queryKey] of queries) {
        const state = queryClient.getQueryState(queryKey);
        const updatedAt = state?.dataUpdatedAt ?? 0;
        const isStale = !state?.data || Date.now() - updatedAt > HOME_STALE_TIME;
        if (isStale) {
            void queryClient.invalidateQueries({ queryKey, refetchType: 'active' });
        }
    }
    // Sections never fetched yet have no cache entry to iterate; their
    // mounted observers fetch on mount/focus by themselves.
}
