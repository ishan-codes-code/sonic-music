import { useMemo } from 'react';
import { CleanedSearchResult } from '@/features/search/types';
import { useSearchPrefsStore } from '../store/searchPrefsStore';

type UseRecentSongsReturn = {
  recentSongs: CleanedSearchResult[];
  addSong: (song: CleanedSearchResult) => Promise<void>;
  removeSong: (id: string, type?: string, source?: string) => Promise<void>;
  clearRecent: () => Promise<void>;
};

// Thin selector over the pre-hydrated search prefs store: the search screen
// reads recents synchronously instead of flashing an empty state while
// AsyncStorage loads after mount. Public API unchanged.
export function useRecentSongs(): UseRecentSongsReturn {
  const recentSongs = useSearchPrefsStore((s) => s.recents.value);
  const addSong = useSearchPrefsStore((s) => s.addSong);
  const removeSong = useSearchPrefsStore((s) => s.removeSong);
  const clearRecent = useSearchPrefsStore((s) => s.clearRecent);

  return useMemo(
    () => ({ recentSongs, addSong, removeSong, clearRecent }),
    [recentSongs, addSong, removeSong, clearRecent],
  );
}
