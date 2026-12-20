import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_CACHE_SIZE_BYTES,
  parseCacheSizeBytes,
  type CacheSizeBytes,
} from '../utils/cacheSize';

// --------------------------------------------------------------------------
// Per-device cache-size preference (@sonic_cache_size_bytes).
//
// AsyncStorage, not SecureStore: this is non-secret device configuration
// (same class as the server URL), and it must survive logout and server
// switches. Both resets clear only scoped keys (SecureStore tokens on
// logout; tokens + server/user-scoped home-section copies on server
// switch) and never sweep AsyncStorage, so this key is untouched by them.
// --------------------------------------------------------------------------

const CACHE_SIZE_KEY = '@sonic_cache_size_bytes';

/**
 * Reads the persisted cache size. Missing, invalid or unreadable values
 * resolve to the default: player setup must never fail over a preference.
 */
export async function getStoredCacheSizeBytes(): Promise<CacheSizeBytes> {
  try {
    return parseCacheSizeBytes(await AsyncStorage.getItem(CACHE_SIZE_KEY));
  } catch {
    return DEFAULT_CACHE_SIZE_BYTES;
  }
}

/** Persists a picker option as its decimal byte count. */
export async function setStoredCacheSizeBytes(
  bytes: CacheSizeBytes,
): Promise<void> {
  await AsyncStorage.setItem(CACHE_SIZE_KEY, String(bytes));
}
