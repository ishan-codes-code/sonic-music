import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_LIBRARY_LAYOUT,
  parseLibraryLayout,
  toggleLibraryLayout,
  type LibraryLayout,
} from '../utils/libraryLayout';

// Library grid/list preference (@sonic_library_layout), held synchronously
// in memory: the tab stays mounted, so repeat visits render the chosen
// layout on frame 1 with no grid flash. Same hydration rules as the
// search prefs (features/search/utils/hydration): a stored value applies
// only when the user has not toggled first — a fast toggle right after
// mount wins over the late AsyncStorage read. Invalid or unreadable
// stored values resolve to the default via parseLibraryLayout.

const LIBRARY_LAYOUT_KEY = '@sonic_library_layout';

type LibraryLayoutState = {
  layout: LibraryLayout;
  hydrated: boolean;
  userTouched: boolean;
  hydrate: () => Promise<void>;
  setLayout: (layout: LibraryLayout) => Promise<void>;
  toggleLayout: () => Promise<void>;
};

// In-flight guard: a failed read releases it so a later hydrate() retries.
let hydrationStarted = false;

export const useLibraryLayoutStore = create<LibraryLayoutState>((set, get) => ({
  layout: DEFAULT_LIBRARY_LAYOUT,
  hydrated: false,
  userTouched: false,

  hydrate: async () => {
    if (hydrationStarted) return;
    hydrationStarted = true;
    try {
      const stored = parseLibraryLayout(
        await AsyncStorage.getItem(LIBRARY_LAYOUT_KEY),
      );
      // Applied inside set() so a toggle that landed while the read was
      // in flight is observed (userTouched) and the stale value dropped.
      set((s) =>
        s.userTouched
          ? { hydrated: true }
          : { layout: stored, hydrated: true },
      );
    } catch (e) {
      console.error('Failed to load library layout', e);
      hydrationStarted = false;
    }
  },

  setLayout: async (layout) => {
    set({ layout, userTouched: true });
    try {
      await AsyncStorage.setItem(LIBRARY_LAYOUT_KEY, layout);
    } catch (e) {
      console.error('Failed to persist library layout', e);
    }
  },

  toggleLayout: async () => {
    await get().setLayout(toggleLibraryLayout(get().layout));
  },
}));
