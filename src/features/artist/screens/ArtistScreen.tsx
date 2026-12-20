import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { View, BackHandler } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { Image as ExpoImage } from 'expo-image';
import { AlertCircle, User } from 'lucide-react-native';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { AnimatedPressable } from '@/components/AnimatedPressable';
import type { CleanedSearchResult } from '@/features/search/types';
import { buildPlayPayload } from '@/features/search/utils/playPayload';
import { getListArtworkUrl } from '@/features/search/utils/artwork';
import type { PlaySongMetadata } from '@/features/playback/types';
import { usePlayer } from '@/features/playback';
import { MINIPLAYER_LIST_BOTTOM_PADDING } from '@/features/miniplayer/constants';
import { useArtistCatalog, useArtistEnrichment } from '../hooks/useArtist';
import { formatFanCount } from '../utils/artistHelpers';
import type { ArtistRelease, DeezerRelatedArtist } from '../types';
import { ArtistStickyHeader } from '../components/ArtistStickyHeader';
import ArtistHero from '../components/ArtistHero';
import ArtistTopSongsSection from '../components/ArtistTopSongsSection';
import ArtistDiscographySection from '../components/ArtistDiscographySection';
import ArtistRelatedSection from '../components/ArtistRelatedSection';
import ArtistSkeleton from '../components/ArtistSkeleton';

const HEADER_THRESHOLD = 220;

export function ArtistScreen() {
    const { id, name, genre, artwork } = useLocalSearchParams<{
        id: string;
        name?: string;
        genre?: string;
        artwork?: string;
    }>();

    const router = useRouter();
    const insets = useSafeAreaInsets();
    const scrollY = useSharedValue(0);

    // Frame-1 header: route params render instantly while queries load.
    const initialName = name ?? '';
    const initialGenre = genre ?? '';
    const initialArtwork = artwork && artwork.length > 0 ? artwork : undefined;

    const catalogQuery = useArtistCatalog(id, initialName);
    const catalog = catalogQuery.data;
    const artistName = catalog?.artistName || initialName;
    const enrichmentQuery = useArtistEnrichment(artistName);
    const enrichment = enrichmentQuery.data ?? null;

    const { play, playNext, addToQueue } = usePlayer();

    // ── Back (header arrow + Android hardware back) ──────────────────────────
    const goBack = useCallback(() => {
        if (router.canGoBack()) {
            router.back();
        } else {
            router.navigate('/search');
        }
    }, [router]);

    const goBackRef = useRef(goBack);
    goBackRef.current = goBack;

    useFocusEffect(
        useCallback(() => {
            const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
                goBackRef.current();
                return true;
            });
            return () => subscription.remove();
        }, []),
    );

    // ── Scroll tracking (UI thread → sticky header) ──────────────────────────
    const scrollHandler = useAnimatedScrollHandler({
        onScroll: (event) => {
            'worklet';
            scrollY.value = event.contentOffset.y;
        },
    });

    // ── Playback (rows never call usePlayer() themselves) ────────────────────
    const handleSongPress = useCallback((song: CleanedSearchResult) => {
        play(buildPlayPayload(song));
    }, [play]);

    const handlePlayNext = useCallback((payload: PlaySongMetadata) => {
        void playNext(payload);
    }, [playNext]);

    const handleAddToQueue = useCallback((payload: PlaySongMetadata) => {
        void addToQueue(payload);
    }, [addToQueue]);

    // ── Navigation ───────────────────────────────────────────────────────────
    const handleReleasePress = useCallback((release: ArtistRelease) => {
        router.push({
            pathname: '/(tabs)/collections/[id]',
            params: { id: release.id, isRemote: 'true', from: 'artist' },
        });
    }, [router]);

    const handleRelatedPress = useCallback((artist: DeezerRelatedArtist) => {
        router.push({
            pathname: '/(tabs)/search/artist/[id]',
            params: { id: 'resolve', name: artist.name, artwork: artist.image ?? '' },
        });
    }, [router]);

    // ── Prefetch top-song artwork so pager swipes decode nothing on the fly ──
    useEffect(() => {
        const urls = (catalog?.songs ?? [])
            .map((item) => getListArtworkUrl(item.artwork))
            .filter((uri): uri is string => !!uri);
        if (urls.length > 0) {
            void ExpoImage.prefetch(urls, 'memory-disk').catch(() => { });
        }
    }, [catalog?.songs]);

    const portraitUrl = enrichment?.portraitUrl ?? initialArtwork ?? null;
    const fansLabel = formatFanCount(enrichment?.fanCount);
    const genreLine = catalog?.genre || initialGenre;
    const latestAlbumArtwork = catalog?.releases[0]?.artwork;

    const contentStyle = useMemo(
        () => ({ paddingBottom: MINIPLAYER_LIST_BOTTOM_PADDING + insets.bottom }),
        [insets.bottom],
    );

    const isLoading = catalogQuery.isPending;
    const isError = catalogQuery.isError || !id;
    const isEmpty = !isLoading && !isError && !!catalog && catalog.songs.length === 0 && catalog.releases.length === 0;

    return (
        <View className="flex-1 bg-background">
            <ArtistStickyHeader
                scrollY={scrollY}
                title={artistName || 'Artist'}
                topInset={insets.top}
                threshold={HEADER_THRESHOLD}
                onBack={goBack}
            />

            {isLoading ? (
                <Animated.ScrollView
                    onScroll={scrollHandler}
                    scrollEventThrottle={16}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={contentStyle}
                >
                    <ArtistSkeleton />
                </Animated.ScrollView>
            ) : isError ? (
                <View className="flex-1 items-center justify-center px-8">
                    <View className="bg-white/5 p-5 rounded-full mb-5">
                        <Icon as={AlertCircle} size={40} className="text-muted-foreground" />
                    </View>
                    <Text className="text-foreground text-lg font-display mb-2 text-center">
                        {"Couldn't load artist"}
                    </Text>
                    <Text className="text-muted-foreground text-sm text-center mb-8">
                        {catalogQuery.error instanceof Error
                            ? catalogQuery.error.message
                            : 'It might be unavailable or there\'s a connection issue.'}
                    </Text>
                    <AnimatedPressable
                        onPress={() => catalogQuery.refetch()}
                        scaleTo={0.95}
                        feedback="snappy"
                        className="flex-row items-center bg-amber-300 px-7 py-3 rounded-full"
                    >
                        <Text className="text-black font-semibold">Try Again</Text>
                    </AnimatedPressable>
                </View>
            ) : isEmpty ? (
                <View className="flex-1 items-center justify-center px-8">
                    <View className="bg-white/5 p-5 rounded-full mb-5">
                        <Icon as={User} size={40} className="text-muted-foreground" />
                    </View>
                    <Text className="text-foreground text-lg font-display mb-2 text-center">
                        {artistName || 'Unknown Artist'}
                    </Text>
                    <Text className="text-muted-foreground text-sm text-center">
                        No songs or albums found for this artist.
                    </Text>
                </View>
            ) : (
                <Animated.ScrollView
                    onScroll={scrollHandler}
                    scrollEventThrottle={16}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={contentStyle}
                >
                    <ArtistHero
                        name={artistName}
                        genre={genreLine}
                        fansLabel={fansLabel}
                        portraitUrl={portraitUrl}
                        fallbackArtwork={latestAlbumArtwork}
                        topInset={insets.top}
                    />
                    <ArtistTopSongsSection
                        songs={catalog?.songs ?? []}
                        onSongPress={handleSongPress}
                        onPlayNext={handlePlayNext}
                        onAddToQueue={handleAddToQueue}
                    />
                    <ArtistDiscographySection
                        releases={catalog?.releases ?? []}
                        onReleasePress={handleReleasePress}
                    />
                    {(enrichment?.relatedArtists.length ?? 0) > 0 && (
                        <ArtistRelatedSection
                            related={enrichment!.relatedArtists}
                            onArtistPress={handleRelatedPress}
                        />
                    )}
                </Animated.ScrollView>
            )}
        </View>
    );
}
