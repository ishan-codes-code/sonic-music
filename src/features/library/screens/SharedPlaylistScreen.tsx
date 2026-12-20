import React, { useCallback, useMemo, useRef, useState } from 'react';
import { BackHandler, View, FlatList, ActivityIndicator } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { AlertCircle, BookmarkPlus, ChevronLeft, Mic2, RefreshCw } from 'lucide-react-native';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { AnimatedPressable } from '@/components/AnimatedPressable';
import { MINIPLAYER_LIST_BOTTOM_PADDING } from '@/features/miniplayer/constants';
import { useToast } from '@/features/Toast/hooks/useToast';
import { useAuth } from '@/features/auth';
import { useServerStore } from '@/features/server/store/serverStore';
import { normalizeServerUrl } from '@/features/server/utils/serverConfig';
import { getSessionGeneration } from '@/features/server/utils/sessionGeneration';
import { libraryApi } from '../api/library.api';
import type { SharedPlaylistTrack } from '../types';
import { PlaylistArtwork } from '../components/PlaylistArtwork';
import { isValidPlaylistShareId } from '../utils/playlistShareLink';
import { shareActionErrorMessage, shareErrorCode } from '../utils/shareErrors';

// ─── /p/[id] — shared-playlist preview ──────────────────────────────────────
// Opened from a playlist share link (https /p/<shareId>, routed directly, or
// sonic://playlist/<shareId>, rewritten by +native-intent). Shows the
// sender's metadata + track list and saves a private copy on demand. Preview
// tracks are metadata only — saving never downloads audio (playback
// resolves on demand later, like any pending playlist track), and rows have
// no actions: this screen only previews and saves.

const ARTWORK_SIZE = 160;

function SharedPlaylistSkeleton() {
  return (
    <View className="flex-1 bg-background px-6 pt-16">
      <View className="items-center">
        <Skeleton className="w-40 h-40 rounded-xl" />
        <Skeleton className="h-5 w-48 mt-5 rounded" />
        <Skeleton className="h-3 w-32 mt-2 rounded" />
        <Skeleton className="h-3 w-20 mt-2 rounded" />
        <Skeleton className="h-12 w-56 mt-6 rounded-full" />
      </View>
      <View className="mt-8 gap-5">
        {[1, 2, 3, 4, 5].map((i) => (
          <View key={i} className="flex-row items-center">
            <Skeleton className="w-12 h-12 rounded-md" />
            <View className="flex-1 ml-3">
              <Skeleton className="h-4 w-3/4 rounded" />
              <Skeleton className="h-3 w-1/2 mt-2 rounded" />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function PreviewMessageState({
  title,
  message,
  onRetry,
}: {
  title: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <View className="flex-1 items-center justify-center bg-background px-8">
      <View className="bg-white/5 p-5 rounded-full mb-5">
        <Icon as={AlertCircle} size={40} className="text-muted-foreground" />
      </View>
      <Text className="text-foreground text-lg font-display mb-2 text-center">
        {title}
      </Text>
      {!!message && (
        <Text className="text-muted-foreground text-sm text-center mb-8">
          {message}
        </Text>
      )}
      {!!onRetry && (
        <AnimatedPressable
          onPress={onRetry}
          scaleTo={0.95}
          feedback="snappy"
          className="flex-row items-center gap-2 bg-amber-300 px-7 py-3 rounded-full"
        >
          <Icon as={RefreshCw} size={16} className="text-black" />
          <Text className="text-black font-semibold">Try Again</Text>
        </AnimatedPressable>
      )}
    </View>
  );
}

const SharedTrackRow = React.memo(({ track }: { track: SharedPlaylistTrack }) => {
  const artists = track.artists.length > 0 ? track.artists.join(', ') : 'Unknown Artist';
  return (
    <View className="w-full flex-row items-center" style={{ height: 64 }}>
      <View className="w-12 h-12 bg-secondary/50 overflow-hidden ml-4 mr-3 rounded-md">
        {track.image ? (
          <Image
            source={{ uri: track.image }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            transition={0}
            cachePolicy="memory-disk"
          />
        ) : (
          <View className="flex-1 items-center justify-center">
            <Mic2 size={20} color="#9ca3af" />
          </View>
        )}
      </View>
      <View className="flex-1 justify-center mr-4 py-2">
        <Text numberOfLines={1} className="text-[16px] text-foreground font-display leading-5">
          {track.trackName}
        </Text>
        <Text numberOfLines={1} className="text-sm text-muted-foreground mt-0.5">
          {`Song • ${artists}`}
        </Text>
      </View>
    </View>
  );
});

SharedTrackRow.displayName = 'SharedTrackRow';

export const SharedPlaylistScreen = () => {
  const { id, issuer } = useLocalSearchParams<{ id: string; issuer?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user, status: authStatus } = useAuth();
  const serverUrl = useServerStore((s) => s.serverUrl);

  // Malformed ids never hit the network — same state as an unshared link.
  const rawId = typeof id === 'string' ? id.trim() : '';
  const shareId = isValidPlaylistShareId(rawId) ? rawId : null;

  // Issuer binding: links built by current clients name the deployment
  // that issued the shareId (?issuer=). Preview/save resolve against the
  // recipient's configured server, so a link from another deployment can
  // never resolve here — say so plainly instead of fetching a guaranteed
  // miss. Links without an issuer (older shares) keep today's behaviour.
  const issuerServer =
    typeof issuer === 'string' && issuer.trim()
      ? normalizeServerUrl(issuer)
      : null;
  const issuerMismatch =
    !!issuerServer &&
    !!serverUrl &&
    issuerServer !== normalizeServerUrl(serverUrl);

  // Session-bound cache: the key carries the current server + user, the
  // query only runs while authenticated, and gcTime 0 evicts on unmount —
  // a retained entry from a previous session (e.g. fetched before logout,
  // since unshared by the publisher) can never render or enable Save here.
  const sessionKey = `${serverUrl ?? ''}#${user?.id ?? authStatus}`;
  const previewQuery = useQuery({
    queryKey: ['sharedPlaylistPreview', sessionKey, shareId],
    queryFn: () => libraryApi.previewSharedPlaylist(shareId!),
    enabled: !!shareId && authStatus === 'authenticated' && !issuerMismatch,
    gcTime: 0,
  });

  const [isSaving, setIsSaving] = useState(false);
  const [savedPlaylistId, setSavedPlaylistId] = useState<string | null>(null);

  // ── Back (header arrow + Android hardware back): a shared preview is a
  // playlist detail reached by link, so it lands in Library like any
  // playlist opened without a `from` tab (see CollectionScreen).
  const goBack = useCallback(() => {
    router.navigate('/library');
  }, [router]);

  const goBackRef = useRef(goBack);
  goBackRef.current = goBack;

  // Focus lifecycle for the save navigation below: a save that completes
  // after the user has moved on must not yank them back to the copy.
  const isFocusedRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        goBackRef.current();
        return true;
      });
      return () => {
        isFocusedRef.current = false;
        subscription.remove();
      };
    }, []),
  );

  const handleSave = useCallback(async () => {
    if (!shareId || isSaving || savedPlaylistId) return;
    // Capture the session generation before the save starts: a server
    // switch mid-save makes the result belong to the old session, whose
    // library/navigation this screen must not touch.
    const generationAtStart = getSessionGeneration();
    setIsSaving(true);
    try {
      const result = await libraryApi.saveSharedPlaylist(shareId);
      if (getSessionGeneration() !== generationAtStart) return;
      // Disabled from here on (no duplicate copies): the replace below
      // unmounts this screen, but the flag covers the beat before it lands.
      setSavedPlaylistId(result.id);
      toast.success('Saved to your library');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ['userPlaylists'] });
      // Same-session feedback above always lands; navigation only while
      // this screen is still focused.
      if (isFocusedRef.current) {
        router.replace({
          pathname: '/(tabs)/collections/[id]',
          params: { id: result.id, isRemote: 'false', from: 'library' },
        });
      }
    } catch (error) {
      if (getSessionGeneration() !== generationAtStart) return;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      toast.error(shareActionErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  }, [shareId, isSaving, savedPlaylistId, toast, queryClient, router]);

  const collageImages = useMemo(
    () =>
      (previewQuery.data?.tracks ?? [])
        .map((track) => track.image)
        .filter((image): image is string => !!image),
    [previewQuery.data],
  );

  const contentStyle = useMemo(
    () => ({ paddingBottom: MINIPLAYER_LIST_BOTTOM_PADDING + insets.bottom }),
    [insets.bottom],
  );

  const keyExtractor = useCallback(
    (item: SharedPlaylistTrack, index: number) => `${item.youtubeId}-${index}`,
    [],
  );

  const renderItem = useCallback(
    ({ item }: { item: SharedPlaylistTrack }) => <SharedTrackRow track={item} />,
    [],
  );

  // ─────────────────────────────────────────────────────────────────────────
  // Invalid id (never fetched)
  // ─────────────────────────────────────────────────────────────────────────
  if (!shareId) {
    return (
      <View className="flex-1 bg-background">
        <PreviewMessageState title="This playlist is no longer shared" />
      </View>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Wrong deployment (the link names another issuing server)
  // ─────────────────────────────────────────────────────────────────────────
  if (issuerMismatch) {
    return (
      <View className="flex-1 bg-background">
        <PreviewMessageState
          title="This link is from another server"
          message={`It was shared from ${issuerServer}. Switch to that server in Settings, then open the link again to preview and save it.`}
        />
      </View>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Loading (including while auth resolves: no session-bound data may
  // render or enable Save before the current session is established)
  // ─────────────────────────────────────────────────────────────────────────
  if (previewQuery.isLoading || authStatus !== 'authenticated') {
    return <SharedPlaylistSkeleton />;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Error (rate limits read as temporarily unavailable — both are transient
  // server-side refusals with the same remedy: try again later)
  // ─────────────────────────────────────────────────────────────────────────
  if (previewQuery.isError || !previewQuery.data) {
    const code = shareErrorCode(previewQuery.error);
    if (code === 'SHARE_NOT_FOUND') {
      return (
        <View className="flex-1 bg-background">
          <PreviewMessageState title="This playlist is no longer shared" />
        </View>
      );
    }
    if (code === 'SHARING_UNAVAILABLE' || code === 'SHARING_RATE_LIMITED') {
      return (
        <View className="flex-1 bg-background">
          <PreviewMessageState
            title="Sharing is temporarily unavailable, try again later"
            onRetry={() => previewQuery.refetch()}
          />
        </View>
      );
    }
    return (
      <View className="flex-1 bg-background">
        <PreviewMessageState
          title="Couldn't load this playlist"
          message="It might be unavailable or there's a connection issue."
          onRetry={() => previewQuery.refetch()}
        />
      </View>
    );
  }

  const preview = previewQuery.data;
  const saveDisabled = isSaving || savedPlaylistId !== null;

  // ─────────────────────────────────────────────────────────────────────────
  // Main
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <View className="flex-1 bg-background">
      {/* Top bar: back only (the hero below carries the playlist identity) */}
      <View
        className="flex-row items-center px-4"
        style={{ paddingTop: insets.top + 8, height: insets.top + 64 }}
      >
        <AnimatedPressable
          scaleTo={0.85}
          feedback="snappy"
          hitSlopSize={10}
          onPress={goBack}
          accessibilityLabel="Go back"
          className="w-10 h-10 items-center justify-center rounded-full bg-white/10"
        >
          <Icon as={ChevronLeft} size={22} className="text-foreground" />
        </AnimatedPressable>
        <View className="flex-1 items-center pr-10">
          <Text className="text-sm text-muted-foreground font-sans tracking-wide">
            Shared playlist
          </Text>
        </View>
      </View>

      <FlatList
        data={preview.tracks}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={contentStyle}
        ListHeaderComponent={
          <View className="items-center px-8 pt-2 pb-6">
            <View className="w-40 h-40 overflow-hidden rounded-xl bg-accent/50 border border-border/50">
              <PlaylistArtwork
                thumbnailUrl={collageImages.length > 0 ? collageImages : null}
                size={ARTWORK_SIZE}
              />
            </View>
            <Text className="text-foreground text-xl font-display text-center mt-5">
              {preview.name}
            </Text>
            {!!preview.description && (
              <Text className="text-muted-foreground text-sm text-center mt-2 leading-relaxed">
                {preview.description}
              </Text>
            )}
            <Text className="text-muted-foreground text-xs font-sans mt-2">
              {`${preview.trackCount} songs`}
            </Text>
            <AnimatedPressable
              onPress={() => void handleSave()}
              disabled={saveDisabled}
              scaleTo={0.97}
              feedback="snappy"
              className="flex-row items-center gap-2 bg-amber-300 pl-6 pr-7 py-3 rounded-full mt-6"
            >
              {isSaving ? (
                <ActivityIndicator size="small" color="#000" />
              ) : (
                <Icon as={BookmarkPlus} size={18} className="text-black" />
              )}
              <Text className="text-black font-semibold">
                {savedPlaylistId ? 'Saved' : isSaving ? 'Saving…' : 'Save to library'}
              </Text>
            </AnimatedPressable>
          </View>
        }
        ListEmptyComponent={
          <View className="items-center justify-center py-16 px-8">
            <Text className="text-foreground text-base font-display mb-2 text-center">
              No songs yet
            </Text>
            <Text className="text-muted-foreground text-sm text-center leading-relaxed">
              This shared playlist has no tracks available.
            </Text>
          </View>
        }
      />
    </View>
  );
};
