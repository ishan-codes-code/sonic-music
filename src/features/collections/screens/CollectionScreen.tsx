import React, { useCallback, useMemo, useRef } from 'react';
import { BackHandler, View, Platform, ScrollView } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { Text } from '@/components/ui/text';
import { mapHomeSectionToCollection, useCollection } from '../hooks/useCollection';
import { useCollectionPlayback } from '../hooks/useCollectionPlayback';
import { useCollectionActions } from '../hooks/useCollectionActions';
import { useHomeSection } from '@/features/home/hooks/useFeedSections';
import { MIX_SECTION_IDS } from '@/features/home/types';
import type { HomeSectionId } from '@/features/home/types';
import { CollectionAlbumHeader } from '../components/CollectionAlbumHeader';
import CollectionSkeleton from '../components/CollectionSkeleton';
import { StickyCollectionHeader } from '../components/StickyCollectionHeader';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CollectionTrack } from '../types';
import Animated, {
    useSharedValue,
    useAnimatedScrollHandler,
} from 'react-native-reanimated';
import { useArtworkColors, FALLBACK_ARTWORK_COLORS } from '@/features/artwork-colors';
import { LinearGradient } from 'expo-linear-gradient';
import { AnimatedPressable } from '@/components/AnimatedPressable';
import { AlertCircle, RefreshCw, Music2 } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import { usePlaybackStore, usePlayer } from '@/features/playback';
import { controlTintFor } from '@/features/playback/utils/playerGradient';
import tinycolor from 'tinycolor2';
import { MINIPLAYER_LIST_BOTTOM_PADDING } from '@/features/miniplayer/constants';
import SongListCard from '../components/SongListCard';
import { useAuth } from '@/features/auth';
import { isFavoritesPlaylist } from '@/features/library/utils/favoritesFirst';
import { deriveCollectionControlState } from '../utils/collectionControlState';
import { AddPlaylistModal } from '@/features/library/components/AddPlaylistModal';
import { DeletePlaylistDialog } from '@/features/library/components/DeletePlaylistDialog';
import { SharePlaylistDialog } from '@/features/library/components/SharePlaylistDialog';

// ─── Constants ────────────────────────────────────────────────────────────────

const HEADER_THRESHOLD = 200;
const ITEM_HEIGHT = 64;
// ─── Screen ───────────────────────────────────────────────────────────────────

type CollectionFromTab = 'home' | 'library' | 'search';

const FROM_TAB_HREF: Record<CollectionFromTab, '/home' | '/library' | '/search'> = {
    home: '/home',
    library: '/library',
    search: '/search',
};

export const CollectionScreen = () => {
    const { id, isRemote, mix, from } = useLocalSearchParams<{ id: string; isRemote: string; mix: string; from: string }>();

    const insets = useSafeAreaInsets();
    const scrollY = useSharedValue(0);

    const isRemoteVal = isRemote === 'true';
    // Personalised home mixes (?mix=<section>): read the SAME
    // ['home', section] query the home card used, so the mix opens from
    // cache; the normal collection query stays disabled.
    const mixSection = (MIX_SECTION_IDS as string[]).includes(mix ?? '')
        ? (mix as HomeSectionId)
        : undefined;
    const isMix = !!mixSection;
    const mixQuery = useHomeSection(mixSection ?? 'on-repeat', isMix);

    const {
        data: regularCollection,
        rawSongs,
        playbackToken,
        isLoading: isRegularLoading,
        isError: isRegularError,
        refetch: refetchRegular,
    } = useCollection(isMix ? '' : id, isRemoteVal);

    const collection = useMemo(
        () =>
            isMix
                ? (mixQuery.data ? mapHomeSectionToCollection(mixSection, mixQuery.data) : undefined)
                : regularCollection,
        [isMix, mixSection, mixQuery.data, regularCollection],
    );
    const isLoading = isMix ? mixQuery.isLoading : isRegularLoading;
    // Mix error state only when there is no data (saved/stale data wins).
    const isError = isMix ? mixQuery.isError && !mixQuery.data : isRegularError;
    const refetch = isMix ? mixQuery.refetch : refetchRegular;

    const { user } = useAuth();
    const isFavorite = !!collection && isFavoritesPlaylist(
        { id: collection.id, isSystem: collection.isSystem },
        user?.favoritesPlaylistId,
    );

    const currentSong = usePlaybackStore((s) => s.currentSong);
    const currentTrack = usePlaybackStore((s) => s.currentTrack);
    const playlistMeta = usePlaybackStore((s) => s.playlistMeta);
    const listMeta = usePlaybackStore((s) => s.listMeta);
    const playbackStatus = usePlaybackStore((s) => s.status);
    const isThisQueueActive = playlistMeta?.playlistId === collection?.id
        || listMeta?.listId === collection?.id;
    // Installed-queue binding: startup publishes meta before the first
    // track installs (optimistic song, `currentTrack === null`), so the
    // control state requires an installed track on top of the meta match.
    const controlState = deriveCollectionControlState({
        collectionId: collection?.id,
        playlistMetaId: playlistMeta?.playlistId ?? null,
        listMetaId: listMeta?.listId ?? null,
        isInstalled: isThisQueueActive && currentTrack !== null,
        status: playbackStatus,
    });

    const router = useRouter();
    const navigation = useNavigation();

    // ── Back (single handler for header arrow + Android hardware back) ───────
    // Callers pass from=home|library|search; goBack navigates to that tab
    // (never push). from=artist (Artist page discography) switches to the
    // search tab WITHOUT resetting its nested stack, landing back on the
    // Artist page with state and scroll intact. Without `from` (deep link):
    // albums and mixes go Home, playlists go Library — decided from the
    // loaded collection when known, else from the mix/isRemote params.
    const fromTab: CollectionFromTab | undefined =
        from === 'home' || from === 'library' || from === 'search' ? from : undefined;

    const goBack = useCallback(() => {
        if (from === 'artist') {
            // Tab switch only: router.navigate('/search') would pop the search
            // stack back to index and lose the Artist page.
            navigation.navigate('search' as never);
            return;
        }
        const tab: CollectionFromTab =
            fromTab ??
            (collection
                ? collection.isMix || collection.type === 'album'
                    ? 'home'
                    : 'library'
                : isMix || isRemoteVal
                    ? 'home'
                    : 'library');
        router.navigate(FROM_TAB_HREF[tab]);
    }, [from, fromTab, collection, isMix, isRemoteVal, router, navigation]);

    const goBackRef = useRef(goBack);
    goBackRef.current = goBack;

    // Hardware back only while this screen is focused (blur removes it).
    useFocusEffect(
        useCallback(() => {
            const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
                goBackRef.current();
                return true;
            });
            return () => subscription.remove();
        }, []),
    );

    const artworkUrl = useMemo(() => {
        if (!collection?.artwork) return undefined;
        if (Array.isArray(collection.artwork)) {
            return collection.artwork[0];
        }
        return collection.artwork;
    }, [collection?.artwork]);

    const { colors: artworkColors } = useArtworkColors(artworkUrl);
    // Sanitised `#rrggbb` tint (`primary` is always a valid hex string,
    // unlike the raw `base`); fallback matches the service default.
    const tintHex = artworkColors?.primary ?? FALLBACK_ARTWORK_COLORS.primary;

    // Artwork-accented buttons: `controlTintFor` result as-is (the same
    // derivation PlayerScreen uses). While extraction is still running the
    // accent is a neutral dark grey (must match NEUTRAL_ACCENT in the
    // headers) — never amber — and the headers animate neutral → accent
    // when the palette resolves.
    const { accentColor, onAccentColor } = useMemo(() => {
        const accent = artworkColors ? controlTintFor(artworkColors) : '#2a2a2a';
        return {
            accentColor: accent,
            onAccentColor: tinycolor.mostReadable(accent, ['#0a0a0a', '#FFFFFF']).toHexString(),
        };
    }, [artworkColors]);

    // ── Scroll tracking ──────────────────────────────────────────────────────
    const scrollHandler = useAnimatedScrollHandler({
        onScroll: (event) => {
            'worklet';
            scrollY.value = event.contentOffset.y;
        },
    });

    const { play, playPlaylist, playList, playNext, addToQueue, skipToPlaylistIndex, skipToListIndex, removeFromQueueBySongId, pause, resume } = usePlayer();

    const { handlePlay, handleSongPress, handlePlayNext, handleAddToQueue } =
        useCollectionPlayback({
            collection,
            rawSongs,
            playbackToken,
            isThisQueueActive,
            play,
            playPlaylist,
            playList,
            playNext,
            addToQueue,
            skipToPlaylistIndex,
            skipToListIndex,
        });

    // One toggle for the hero pill + sticky header, bound to the INSTALLED
    // queue for this collection: play when idle, pause/resume once
    // installed, and a no-op while pending/loading (never pause/resume
    // another queue, never queue a second start mid-startup).
    const handleTogglePlay = useCallback(() => {
        if (controlState === 'playing') {
            pause();
        } else if (controlState === 'paused') {
            void resume();
        } else if (controlState === 'idle') {
            handlePlay();
        }
    }, [controlState, handlePlay, pause, resume]);

    const {
        playlistToDelete,
        setPlaylistToDelete,
        playlistToEdit,
        setPlaylistToEdit,
        playlistToShare,
        setPlaylistToShare,
        isSharing,
        handleUpdatePlaylist,
        confirmDelete,
        confirmSharePublish,
        handleMorePress,
        handleSharePress,
        canShare,
        handleRemoveSong,
        canRemoveSongs,
        isRemoving,
        isDeleting,
        isUpdating,
    } = useCollectionActions({
        collection,
        refetch,
        isThisQueueActive,
        removeFromQueueBySongId,
    });

    // ── List ─────────────────────────────────────────────────────────────────
    const renderItem = useCallback(
        ({ item, index }: { item: CollectionTrack; index: number }) => {
            const isActive = !!currentSong && (
                (!!item.songId && item.songId === currentSong.id) ||
                (!!item.youtubeId && !!currentSong.youtubeId && item.youtubeId === currentSong.youtubeId) ||
                item.id === currentSong.externalId ||
                item.id === currentSong.trackKey ||
                item.id === currentSong.id
            );
            return (
                <SongListCard
                    track={item}
                    onPress={handleSongPress}
                    onPlayNext={handlePlayNext}
                    onAddToQueue={handleAddToQueue}
                    isActive={isActive}
                    hideShare={!!collection?.isMix}
                    trackNumber={collection?.type === 'album' ? index + 1 : undefined}
                    showArtwork={collection?.type !== 'album'}
                    onRemove={canRemoveSongs && !isRemoving ? handleRemoveSong : undefined}
                />
            );
        },
        [handleSongPress, handlePlayNext, handleAddToQueue, handleRemoveSong, canRemoveSongs, isRemoving, currentSong, collection?.isMix, collection?.type]
    );

    const keyExtractor = useCallback((item: CollectionTrack) => item.id, []);

    const getItemLayout = useCallback(
        (_: any, index: number) => ({
            length: ITEM_HEIGHT,
            offset: ITEM_HEIGHT * index,
            index,
        }),
        []
    );

    // ── Header ───────────────────────────────────────────────────────────────
    const ListHeader = useMemo(
        () => (
            <View className="mb-1">
                <CollectionAlbumHeader
                    collection={collection!}
                    onPlay={handlePlay}
                    onTogglePlay={handleTogglePlay}
                    controlState={controlState}
                    isFavorite={isFavorite}
                    accentColor={accentColor}
                    onAccentColor={onAccentColor}
                    onMorePress={handleMorePress}
                    onSharePress={handleSharePress}
                    canShare={canShare}
                />
            </View>
        ),
        [collection, handlePlay, handleTogglePlay, controlState, isFavorite, accentColor, onAccentColor, handleMorePress, handleSharePress, canShare]
    );

    // ── Empty state ──────────────────────────────────────────────────────────
    const ListEmpty = useMemo(
        () => (
            <View className="items-center justify-center py-16 px-8">
                <View
                    className="w-20 h-20 rounded-full items-center justify-center mb-5"
                    style={{ backgroundColor: 'rgba(255,255,255,0.07)' }}
                >
                    <Icon as={Music2} size={34} className="text-muted-foreground" />
                </View>
                <Text className="text-foreground text-base font-display mb-2 text-center">
                    No songs yet
                </Text>
                <Text className="text-muted-foreground text-sm text-center leading-relaxed">
                    {collection?.isMix
                        ? 'This mix has no tracks available.'
                        : collection?.type === 'playlist'
                            ? 'Add songs to this playlist to get started.'
                            : 'This album has no tracks available.'}
                </Text>
            </View>
        ),
        [collection?.type, collection?.isMix]
    );

    const contentStyle = useMemo(
        () => ({ paddingTop: insets.top + 56, paddingBottom: MINIPLAYER_LIST_BOTTOM_PADDING + insets.bottom }),
        [insets.top, insets.bottom]
    );

    // ─────────────────────────────────────────────────────────────────────────
    // Loading
    // ─────────────────────────────────────────────────────────────────────────
    if (isLoading) {
        return (
            <View className="flex-1 bg-background">
                <StickyCollectionHeader
                    scrollY={scrollY}
                    title=""
                    insets={insets}
                    threshold={HEADER_THRESHOLD}
                    tracksLength={0}
                    onBack={goBack}
                />
                {/* Plain ScrollView: loading scrolls must not move scrollY
                    before the real FlatList (and its sticky header) mounts. */}
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={contentStyle}
                >
                    <View
                        accessible
                        accessibilityRole="progressbar"
                        accessibilityLabel="Loading collection"
                    >
                        <CollectionSkeleton />
                    </View>
                </ScrollView>
            </View>
        );
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Error
    // ─────────────────────────────────────────────────────────────────────────
    if (isError || !collection) {
        return (
            <View className="flex-1 bg-background">
                <StickyCollectionHeader
                    scrollY={scrollY}
                    title=""
                    insets={insets}
                    threshold={HEADER_THRESHOLD}
                    tracksLength={0}
                    onBack={goBack}
                />
                <View className="flex-1 items-center justify-center px-8">
                    <View className="bg-white/5 p-5 rounded-full mb-5">
                        <Icon as={AlertCircle} size={40} className="text-muted-foreground" />
                    </View>
                    <Text className="text-foreground text-lg font-display mb-2 text-center">
                        {"Couldn't load collection"}
                    </Text>
                    <Text className="text-muted-foreground text-sm text-center mb-8">
                        {"It might be unavailable or there's a connection issue."}
                    </Text>
                    <AnimatedPressable
                        onPress={() => refetch()}
                        scaleTo={0.95}
                        feedback="snappy"
                        className="flex-row items-center gap-2 bg-amber-300 px-7 py-3 rounded-full"
                    >
                        <Icon as={RefreshCw} size={16} className="text-black" />
                        <Text className="text-black font-semibold">Try Again</Text>
                    </AnimatedPressable>
                </View>
            </View>
        );
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Main
    // ─────────────────────────────────────────────────────────────────────────
    return (
        <View className="flex-1 bg-background">
            {/* Top-anchored atmospheric wash: rich behind the hero, fading
                to crisp #0a0a0a before the track list (no #000000 seam). */}
            <LinearGradient
                colors={[tintHex, 'rgba(10,10,10,0.65)', '#0a0a0a']}
                locations={[0, 0.55, 1]}
                style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 460 }}
                pointerEvents="none"
            />

            <StickyCollectionHeader
                scrollY={scrollY}
                title={collection.title}
                insets={insets}
                threshold={HEADER_THRESHOLD}
                tracksLength={collection.tracks.length}
                onBack={goBack}
                onTogglePlay={handleTogglePlay}
                controlState={controlState}
                accentColor={accentColor}
                onAccentColor={onAccentColor}
            />

            <Animated.FlatList
                data={collection.tracks}
                extraData={currentSong?.id + '_' + isThisQueueActive}
                keyExtractor={keyExtractor}
                renderItem={renderItem}
                getItemLayout={getItemLayout}
                ListHeaderComponent={ListHeader}
                ListEmptyComponent={ListEmpty}
                onScroll={scrollHandler}
                scrollEventThrottle={16}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={contentStyle}
                initialNumToRender={8}
                maxToRenderPerBatch={10}
                updateCellsBatchingPeriod={50}
                windowSize={11}
                removeClippedSubviews={Platform.OS === 'android'}
            />

            <AddPlaylistModal
                visible={!!playlistToEdit}
                isCreating={false}
                isUpdating={isUpdating}
                playlist={playlistToEdit}
                onCancel={() => setPlaylistToEdit(null)}
                onUpdate={handleUpdatePlaylist}
            />

            <DeletePlaylistDialog
                playlist={playlistToDelete}
                onClose={() => setPlaylistToDelete(null)}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
            />

            <SharePlaylistDialog
                playlist={playlistToShare}
                onClose={() => setPlaylistToShare(null)}
                onConfirm={confirmSharePublish}
                isSharing={isSharing}
            />
        </View>
    );
};
