import { usePlayer } from '@/features/playback';
import { searchYtm } from '@/features/search/api/ytmSearch.api';
import { buildPlayPayload } from '@/features/search/utils/playPayload';
import { isValidShareId, type ShareSource } from '../utils/shareLink';
import { toastImperative } from '@/features/Toast/utils/toastSingleton';
import { useFocusEffect, useLocalSearchParams, usePathname, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';

// ─── iTunes API helpers ──────────────────────────────────────────────────────

const ITUNES_LOOKUP_BASE = 'https://itunes.apple.com/lookup';

interface ItunesLookupResult {
  wrapperType: 'track';
  kind: 'song';
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName: string;
  previewUrl: string;
  artworkUrl100: string;
  trackTimeMillis: number;
  releaseDate: string;
  primaryGenreName: string;
}

interface ItunesLookupResponse {
  resultCount: number;
  results: ItunesLookupResult[];
}

async function fetchItunesSong(
  id: string,
  signal?: AbortSignal,
): Promise<ItunesLookupResult> {
  const response = await fetch(`${ITUNES_LOOKUP_BASE}?id=${encodeURIComponent(id)}`, {
    signal,
  });
  if (!response.ok) {
    throw new Error('Failed to fetch from iTunes API');
  }
  const data: ItunesLookupResponse = await response.json();
  if (!data.results || data.results.length === 0) {
    throw new Error('Song not found on iTunes');
  }
  return data.results[0];
}

function itunesToCleanResult(item: ItunesLookupResult) {
  const artwork = item.artworkUrl100?.replace('100x100bb', '600x600bb');
  const mins = Math.floor(item.trackTimeMillis / 60000);
  const secs = Math.floor((item.trackTimeMillis % 60000) / 1000);
  const durationStr = `${mins}:${secs.toString().padStart(2, '0')}`;
  const year = item.releaseDate ? new Date(item.releaseDate).getFullYear().toString() : '';

  return {
    id: item.trackId.toString(),
    title: item.trackName,
    artist: item.artistName,
    album: item.collectionName,
    artwork,
    preview: item.previewUrl,
    duration: durationStr,
    durationSec:
      item.trackTimeMillis > 0
        ? Math.round(item.trackTimeMillis / 1000)
        : undefined,
    year,
    genre: item.primaryGenreName,
    type: 'song' as const,
  };
}

// ─── Route ───────────────────────────────────────────────────────────────────

/**
 * /song/[id] — Deep-link / share resolver for a single song.
 *
 * The `:id` segment is an EXTERNAL id (never the backend UUID) and `source`
 * says how to resolve it: `itunes` (digits → iTunes lookup) or `ytm`
 * (11-char video id → backend `/search` match). Anything else is rejected
 * before any network call.
 *
 * Flow:
 *   1. Validate source + id
 *   2. Resolve metadata to a play payload (iTunes lookup or YTM search match)
 *   3. Fire play() — player shows an optimistic loading state
 *   4. Switch the tab to /home, then push /player over it — so dismissing
 *      the player lands on /home, never back on this resolver
 *   5. On any failure → toast + redirect to /home
 *
 * Re-entry: (tabs) keeps this screen mounted, so a later link must re-run
 * resolution without a remount. A different id/source remounts via the
 * route key plus the param effect below; reopening the SAME link changes
 * neither, so the focus effect re-runs it on focus gain (after step 4 the
 * tab underneath /player is /home, so a focus gain here is a genuine
 * re-entry, never the /player Back path). Every attempt supersedes the
 * previous one: stale fetches are aborted and stale continuations never
 * toast or navigate.
 *
 * Examples:
 *   sonic://song/dQw4w9WgXcQ?source=ytm&it=1440833098 (`it` is preview-only, ignored here)
 *   https://music-sonic.vercel.app/song/1440833098?source=itunes
 */
export default function SongDeepLinkRoute() {
  const { id, source } = useLocalSearchParams<{ id: string; source?: string }>();
  const { play } = usePlayer();
  const router = useRouter();
  const pathname = usePathname();

  // Latest params for the stable callbacks below: the focus callback must
  // not depend on the params (a changed callback re-fires while focused).
  const paramsRef = useRef({ id, source });
  paramsRef.current = { id, source };
  const linkKey = `${source ?? ''}|${typeof id === 'string' ? id : ''}`;

  // Latest pathname for the post-commit fallback: read at resolution time,
  // not from a stale closure.
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  // Attempt lifecycle. Every start supersedes the previous attempt: the
  // generation bump makes its continuations silent and the abort cancels
  // its fetch. `inFlightKey` dedupes the mount/focus double-fire (and
  // StrictMode re-invocation, whose cleanup supersedes before re-running).
  // `committed` marks that this attempt already navigated to /player, so
  // the blur from that very navigation cannot cancel its track await. The
  // in-flight key clears at commit (not after the track await) so tapping
  // the same link again while play() resolves can start a fresh attempt.
  const generationRef = useRef(0);
  const inFlightKeyRef = useRef<string | null>(null);
  const committedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const supersede = useCallback(() => {
    generationRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightKeyRef.current = null;
    committedRef.current = false;
  }, []);

  const startResolve = useCallback(() => {
    const { id: rawParam, source: rawSource } = paramsRef.current;
    const rawId = typeof rawParam === 'string' ? rawParam.trim() : '';
    const key = `${rawSource ?? ''}|${typeof rawParam === 'string' ? rawParam : ''}`;
    if (inFlightKeyRef.current === key) return;

    supersede();
    const gen = generationRef.current;
    inFlightKeyRef.current = key;
    committedRef.current = false;

    const isCurrent = () => generationRef.current === gen;
    const controller = new AbortController();
    abortRef.current = controller;

    function fail(text: string) {
      toastImperative.show({
        type: 'error',
        text1: text,
        visibilityTime: 4000,
      });
      router.replace('/home');
    }

    // A failed play leaves /home underneath /player: dismiss the player
    // only if it is still showing — never yank a user who moved on.
    function dismissPlayerIfShowing() {
      if (pathnameRef.current === '/player' && router.canGoBack()) {
        router.back();
      }
    }

    void (async () => {
      try {
        // ── 1. Validate ─────────────────────────────────────────────────
        // Unknown source or malformed id → home before any network call.
        const validSource: ShareSource | null =
          rawSource === 'itunes' || rawSource === 'ytm' ? rawSource : null;
        if (!validSource || !isValidShareId(validSource, rawId)) {
          if (isCurrent()) fail('Invalid song link');
          return;
        }

        if (validSource === 'itunes') {
          // ── iTunes path: lookup → play ────────────────────────────────
          const itunesResult = await fetchItunesSong(rawId, controller.signal);
          if (!isCurrent()) return;
          const song = itunesToCleanResult(itunesResult);

          const trackPromise = play(buildPlayPayload(song));

          // Home tab first, player pushed over it: Back from /player then
          // lands on /home, never back on this resolver.
          committedRef.current = true;
          inFlightKeyRef.current = null;
          router.replace('/home');
          router.push('/player');

          const track = await trackPromise;
          if (!track && isCurrent()) {
            dismissPlayerIfShowing();
          }
          return;
        }

        // ── YouTube Music path: match the video id via backend search ────
        // play() needs trackName + artistName (the backend cannot create a
        // song from a bare video id), so resolve metadata first and only
        // accept the exact video-id match.
        const results = await searchYtm(rawId, controller.signal);
        if (!isCurrent()) return;
        const row = results.find(
          (item) => item.youtubeId === rawId || item.id === rawId,
        );
        if (!row) {
          if (isCurrent()) fail('Song not found');
          return;
        }

        const trackPromise = play(buildPlayPayload(row));

        committedRef.current = true;
        inFlightKeyRef.current = null;
        router.replace('/home');
        router.push('/player');

        const track = await trackPromise;
        if (!track && isCurrent()) {
          dismissPlayerIfShowing();
        }
      } catch (error: any) {
        // Superseded/aborted attempts stay silent — never toast over a
        // newer link.
        if (!isCurrent() || error?.name === 'AbortError') return;
        fail(error?.message ?? 'Could not play song');
      } finally {
        if (isCurrent()) {
          inFlightKeyRef.current = null;
          if (abortRef.current === controller) {
            abortRef.current = null;
          }
        }
      }
    })();
  }, [play, router, supersede]);

  // First mount and param changes (different id/source). Cleanup — key
  // change or unmount — supersedes the in-flight attempt.
  useEffect(() => {
    startResolve();
    return () => supersede();
  }, [linkKey, startResolve, supersede]);

  // Same-link re-entry: reopening the exact same link changes neither the
  // route key nor the params, only focus returns to this still-mounted
  // screen. Blur mid-flight (navigation away before commit) supersedes.
  useFocusEffect(
    useCallback(() => {
      startResolve();
      return () => {
        if (inFlightKeyRef.current && !committedRef.current) {
          supersede();
        }
      };
    }, [startResolve, supersede]),
  );

  // Invisible loader — user lands on the player almost instantly
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#0a0a0a',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <ActivityIndicator size="large" color="#FFD54F" />
    </View>
  );
}
