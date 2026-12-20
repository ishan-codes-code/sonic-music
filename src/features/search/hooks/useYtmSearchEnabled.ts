import { useMemo } from 'react';
import { useSearchPrefsStore } from '../store/searchPrefsStore';

// Thin selector over the pre-hydrated search prefs store: the toggle reads
// its persisted value synchronously instead of flashing OFF while
// AsyncStorage loads after mount. Public API unchanged.
type UseYtmSearchEnabledReturn = {
  ytmEnabled: boolean;
  setYtmEnabled: (enabled: boolean) => Promise<void>;
};

export function useYtmSearchEnabled(): UseYtmSearchEnabledReturn {
  const ytmEnabled = useSearchPrefsStore((s) => s.ytm.value);
  const setYtmEnabled = useSearchPrefsStore((s) => s.setYtmEnabled);

  return useMemo(
    () => ({ ytmEnabled, setYtmEnabled }),
    [ytmEnabled, setYtmEnabled],
  );
}
