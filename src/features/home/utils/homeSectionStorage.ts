import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    HOME_SECTION_STORAGE_PREFIX,
    homeSectionStorageKey,
    parseStoredHomeSection,
} from './homeFeed';
import type { HomeSectionId, HomeSectionResponse } from '../types';

// ─── Persisted /home/* responses ──────────────────────────────────────────────
// Each successful section response is saved under a server+user-scoped key
// and shown on the next launch while the live refetch runs. An empty
// response removes the saved copy (nothing stale to resurrect). Cleared
// wholesale on logout and server switch.

export async function loadHomeSection(
    serverUrl: string,
    userId: string,
    section: HomeSectionId,
): Promise<HomeSectionResponse | null> {
    try {
        const raw = await AsyncStorage.getItem(homeSectionStorageKey(serverUrl, userId, section));
        return parseStoredHomeSection(raw);
    } catch {
        return null;
    }
}

export async function persistHomeSection(
    serverUrl: string,
    userId: string,
    section: HomeSectionId,
    response: HomeSectionResponse,
): Promise<void> {
    const key = homeSectionStorageKey(serverUrl, userId, section);
    try {
        if (response.items.length === 0) {
            await AsyncStorage.removeItem(key);
        } else {
            await AsyncStorage.setItem(key, JSON.stringify(response));
        }
    } catch {
        // Best-effort cache: a storage failure must never break playback sweeps.
    }
}

export async function clearAllHomeSections(): Promise<void> {
    try {
        const keys = await AsyncStorage.getAllKeys();
        const owned = keys.filter((key) => key.startsWith(HOME_SECTION_STORAGE_PREFIX));
        if (owned.length > 0) {
            await AsyncStorage.multiRemove(owned);
        }
    } catch {
        // Best-effort clear (logout/server switch still clear the in-memory cache).
    }
}
