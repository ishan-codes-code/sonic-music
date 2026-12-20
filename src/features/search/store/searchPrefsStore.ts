import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CleanedSearchResult } from '../types';
import {
  applyHydratedValue,
  applyUserValue,
  createHydrationState,
  type HydrationState,
  type StoredRead,
} from '../utils/hydration';
import {
  MAX_RECENT_ITEMS,
  addRecentItem,
  removeRecentEntry,
} from '../utils/recents';

// Search caches (mixed recents + YouTube Music toggle) held synchronously
// in memory so the search screen never renders an empty state first.
// Hydrated once from AsyncStorage when the search tab page mounts; writes
// update state synchronously and persist exactly as the old per-hook code
// did. Recents mix songs, albums and artists; identity is (type, id),
// plus provider for artists — see utils/recents.ts. Persisted rows
// without a type read as songs.

const RECENT_SONGS_KEY = '@sonic_recent_songs';
const MAX_RECENT_SONGS = MAX_RECENT_ITEMS; // can be adjusted via user settings
const YTM_SEARCH_ENABLED_KEY = '@sonic_search_ytm_enabled';

type SearchPrefsState = {
  recents: HydrationState<CleanedSearchResult[]>;
  ytm: HydrationState<boolean>;
  hydrate: () => Promise<void>;
  addSong: (song: CleanedSearchResult) => Promise<void>;
  removeSong: (id: string, type?: string, source?: string) => Promise<void>;
  clearRecent: () => Promise<void>;
  setYtmEnabled: (enabled: boolean) => Promise<void>;
};

// Per-slice in-flight guard: a slice whose read failed is released so a
// later hydrate() call retries it; a slice that hydrated keeps its flag.
const hydrationStarted = { recents: false, ytm: false };

async function readStoredRecents(): Promise<StoredRead<CleanedSearchResult[]>> {
  try {
    const raw = await AsyncStorage.getItem(RECENT_SONGS_KEY);
    if (!raw) return { ok: true, value: undefined };
    return { ok: true, value: JSON.parse(raw) as CleanedSearchResult[] };
  } catch (e) {
    console.error('Failed to load recent songs', e);
    return { ok: false };
  }
}

async function readStoredYtm(): Promise<StoredRead<boolean>> {
  try {
    const stored = await AsyncStorage.getItem(YTM_SEARCH_ENABLED_KEY);
    if (stored === null) return { ok: true, value: undefined };
    return { ok: true, value: JSON.parse(stored) === true };
  } catch (err) {
    console.error('Failed to load YouTube Music search preference', err);
    return { ok: false };
  }
}

export const useSearchPrefsStore = create<SearchPrefsState>((set, get) => ({
  recents: createHydrationState<CleanedSearchResult[]>([]),
  ytm: createHydrationState(false),

  hydrate: async () => {
    const jobs: Promise<void>[] = [];
    if (!hydrationStarted.recents) {
      hydrationStarted.recents = true;
      jobs.push(
        readStoredRecents().then((read) => {
          if (!read.ok) {
            hydrationStarted.recents = false;
            return;
          }
          // Applied inside set() so a user write that landed while the read
          // was in flight is observed (userTouched) and the stale stored
          // value dropped.
          set((s) => ({ recents: applyHydratedValue(s.recents, read) }));
        }),
      );
    }
    if (!hydrationStarted.ytm) {
      hydrationStarted.ytm = true;
      jobs.push(
        readStoredYtm().then((read) => {
          if (!read.ok) {
            hydrationStarted.ytm = false;
            return;
          }
          set((s) => ({ ytm: applyHydratedValue(s.ytm, read) }));
        }),
      );
    }
    await Promise.all(jobs);
  },

  addSong: async (song) => {
    const { recents } = get();
    const updated = addRecentItem(recents.value, song, MAX_RECENT_SONGS);
    set({ recents: applyUserValue(recents, updated) });
    try {
      await AsyncStorage.setItem(RECENT_SONGS_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to persist recent songs', e);
    }
  },

  removeSong: async (id, type, source) => {
    const { recents } = get();
    const updated = removeRecentEntry(recents.value, id, type, source);
    set({ recents: applyUserValue(recents, updated) });
    try {
      await AsyncStorage.setItem(RECENT_SONGS_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to persist recent songs', e);
    }
  },

  clearRecent: async () => {
    const { recents } = get();
    set({ recents: applyUserValue(recents, []) });
    try {
      await AsyncStorage.removeItem(RECENT_SONGS_KEY);
    } catch (e) {
      console.error('Failed to clear recent songs', e);
    }
  },

  setYtmEnabled: async (enabled) => {
    const { ytm } = get();
    set({ ytm: applyUserValue(ytm, enabled) });
    try {
      await AsyncStorage.setItem(YTM_SEARCH_ENABLED_KEY, JSON.stringify(enabled));
    } catch (err) {
      console.error('Failed to save YouTube Music search preference', err);
    }
  },
}));
