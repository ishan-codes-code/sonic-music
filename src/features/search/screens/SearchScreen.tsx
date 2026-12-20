import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
    View,
    FlatList,
    TouchableOpacity,
    TextInput,
    ListRenderItemInfo,
    StyleSheet,
    Keyboard,
    BackHandler,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { X, Music, Search } from 'lucide-react-native';
import { Text } from '@/components/ui/text';
import { useSearchQuery } from '../hooks/useSearchQuery';
import { useRecentSongs } from '../hooks/useRecentSongs';
import { useYtmSearchEnabled } from '../hooks/useYtmSearchEnabled';
import { useSearchPrefsStore } from '../store/searchPrefsStore';
import { buildPlayPayload } from '../utils/playPayload';
import { getListArtworkUrl } from '../utils/artwork';
import { effectiveRecentType, recentItemKey } from '../utils/recents';
import { Image as ExpoImage } from 'expo-image';
import { HistorySongCard } from '@/features/history/components/HistorySongCard';
import { HeaderMenu } from '@/components/ui/header-menu';
import SearchSourceChips from '../components/SearchSourceChips';
import SearchResultsSkeleton from '../components/SearchResultsSkeleton';
import AlbumListCard from '../components/AlbumListCard';
import ArtistListCard from '../components/ArtistListCard';
import { CleanedSearchResult, SearchEntity } from '../types';
import type { PlaySongMetadata } from '@/features/playback/types';
import SongListCard from '../../../components/RemoteSongListCard';
import { Icon } from '@/components/ui/icon';
import { usePlayer } from '@/features/playback';
import { MINIPLAYER_LIST_BOTTOM_PADDING } from '@/features/miniplayer/constants';

// ─── Fixed item height — must match SongListCard exactly ──────────────────────
const ITEM_HEIGHT = 64;

// ─── Static styles — never re-created on render ───────────────────────────────
const styles = StyleSheet.create({
    // Bottom inset clears the tab bar + miniplayer (shared with every tab
    // list); SafeAreaView already applies the bottom edge, so no inset term.
    listContent: { paddingBottom: MINIPLAYER_LIST_BOTTOM_PADDING },
});

export default function SearchScreen() {
    const [localQuery, setLocalQuery] = useState('');
    const [isSearchFocused, setIsSearchFocused] = useState(false);
    const [searchType, setSearchType] = useState<SearchEntity>('song');
    const queryRef = useRef('');
    queryRef.current = localQuery;
    const searchInputRef = useRef<TextInput>(null);
    const router = useRouter();
    const { ytmEnabled } = useYtmSearchEnabled();
    const { data: results = [], isLoading, error } = useSearchQuery(localQuery, ytmEnabled ? 'ytm' : 'itunes', searchType);
    // Entity is the primary selector: the mode follows searchType directly
    // (the source toggle only exists under Songs).
    const showingAlbums = searchType === 'album';
    const showingArtists = searchType === 'artist';
    const { recentSongs, addSong, removeSong, clearRecent } = useRecentSongs();
    const recentsHydrated = useSearchPrefsStore((s) => s.recents.hydrated);
    const { play, playNext, addToQueue } = usePlayer();

    const handleSongPlay = useCallback((song: CleanedSearchResult) => {
        addSong(song);
        Keyboard.dismiss();
        play(buildPlayPayload(song));
    }, [addSong, play]);

    // Albums open the remote collection screen — never play() — and join
    // Recents like songs do.
    const handleAlbumPress = useCallback((album: CleanedSearchResult) => {
        addSong(album);
        Keyboard.dismiss();
        router.push({
            pathname: '/collections/[id]',
            params: { id: album.id, isRemote: 'true', from: 'search' },
        });
    }, [addSong, router]);

    // Artists open the Artist page in the search stack — never play() —
    // and join Recents like songs do. Deezer rows carry a Deezer id, so
    // they resolve by name on the Artist page ('resolve') while the
    // portrait + name render on frame 1; iTunes-fallback rows (source
    // undefined, the historical iTunes default) pass their numeric iTunes
    // id straight through.
    const handleArtistPress = useCallback((artist: CleanedSearchResult) => {
        addSong(artist);
        Keyboard.dismiss();
        router.push({
            pathname: '/(tabs)/search/artist/[id]',
            params: {
                id: artist.source === 'deezer' ? 'resolve' : artist.id,
                name: artist.title,
                genre: artist.genre,
                artwork: artist.artwork ?? '',
            },
        });
    }, [addSong, router]);

    const handleSearchTypeChange = useCallback((entity: SearchEntity) => {
        setSearchType(entity);
    }, []);

    // Stable per-screen queue handlers for the rows (rows must not call
    // usePlayer() themselves).
    const handlePlayNext = useCallback((payload: PlaySongMetadata) => {
        void playNext(payload);
    }, [playNext]);

    const handleAddToQueue = useCallback((payload: PlaySongMetadata) => {
        void addToQueue(payload);
    }, [addToQueue]);

    // The useSearchQuery hook handles debouncing internally.
    const handleQueryChange = useCallback((text: string) => {
        setLocalQuery(text);
    }, []);

    const handleClear = useCallback(() => setLocalQuery(''), []);
    const handleSubmit = useCallback(() => {
        Keyboard.dismiss();
    }, []);

    const handleSearchFocus = useCallback(() => setIsSearchFocused(true), []);
    const handleSearchBlur = useCallback(() => setIsSearchFocused(false), []);

    // Android dismisses the keyboard with the system back/down button
    // without blurring the input, so a hidden keyboard also clears focus
    // (chips then stay only while a query is active). Blurring for real —
    // not just flipping local state — matters: the input must actually
    // lose focus or the next tap never fires onFocus and the chips stay
    // hidden on an empty query. Blur touches neither the typed query nor
    // the Android-back handler below (back with a query still clears it
    // and is consumed before the keyboard hides). Tapping a chip keeps
    // the keyboard up, so taps are unaffected.
    useEffect(() => {
        if (!isSearchFocused) return;
        const subscription = Keyboard.addListener('keyboardDidHide', () => {
            searchInputRef.current?.blur();
            setIsSearchFocused(false);
        });
        return () => subscription.remove();
    }, [isSearchFocused]);

    // Pre-hydrate recents + toggle once so the screen reads them synchronously
    // on first render instead of flashing an empty state.
    useEffect(() => {
        void useSearchPrefsStore.getState().hydrate();
    }, []);

    // Tab focus: retry a failed mount-time hydration, and take Android back
    // while focused (a query clears instead of leaving; otherwise default).
    // Tab blur: dismiss the keyboard; query and results stay (freezeOnBlur
    // keeps this screen mounted, so no state is reset here).
    useFocusEffect(
        useCallback(() => {
            const { recents, ytm, hydrate } = useSearchPrefsStore.getState();
            if (!recents.hydrated || !ytm.hydrated) {
                void hydrate();
            }
            const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
                if (queryRef.current.length > 0) {
                    setLocalQuery('');
                    return true;
                }
                return false;
            });
            return () => {
                subscription.remove();
                Keyboard.dismiss();
            };
        }, []),
    );

    // Prefetch list-size artwork when results arrive so the first scroll does
    // not decode images on the fly. Fire and forget; errors ignored.
    useEffect(() => {
        const urls = results
            .map((item) => getListArtworkUrl(item.artwork))
            .filter((uri): uri is string => !!uri);
        if (urls.length > 0) {
            void ExpoImage.prefetch(urls, 'memory-disk').catch(() => { });
        }
    }, [results]);

    // ─── FlatList callbacks — all stable, zero inline arrows in JSX ───────────
    // Keyed by recentItemKey (type + id, plus provider for artists):
    // results are single-entity per query, but Recents mixes
    // songs/albums/artists whose ids can collide across types/catalogs.
    const keyExtractor = useCallback((item: CleanedSearchResult) => recentItemKey(item), []);

    const getItemLayout = useCallback((_: any, index: number) => ({
        length: ITEM_HEIGHT,
        offset: ITEM_HEIGHT * index,
        index,
    }), []);

    const renderItem = useCallback(({ item }: ListRenderItemInfo<CleanedSearchResult>) => (
        item.type === 'album' ? (
            <AlbumListCard
                album={item}
                onPress={handleAlbumPress}
            />
        ) : item.type === 'artist' ? (
            <ArtistListCard artist={item} onPress={handleArtistPress} />
        ) : (
            <SongListCard
                song={item}
                onPress={() => handleSongPlay(item)}
                onPlayNext={handlePlayNext}
                onAddToQueue={handleAddToQueue}
            />
        )
    ), [handleSongPlay, handleAlbumPress, handleArtistPress, handlePlayNext, handleAddToQueue]);

    const removeRecentItem = useCallback((item: CleanedSearchResult) => (
        removeSong(item.id, effectiveRecentType(item), item.source)
    ), [removeSong]);

    // Recents render by entity type; legacy rows without a type are songs.
    const renderRecentItem = useCallback(({ item }: ListRenderItemInfo<CleanedSearchResult>) => (
        item.type === 'album' ? (
            <AlbumListCard
                album={item}
                onPress={handleAlbumPress}
                onRemove={() => removeRecentItem(item)}
            />
        ) : item.type === 'artist' ? (
            <ArtistListCard
                artist={item}
                onPress={handleArtistPress}
                onRemove={() => removeRecentItem(item)}
            />
        ) : (
            <HistorySongCard
                song={item}
                onPress={() => handleSongPlay(item)}
                onRemove={() => removeRecentItem(item)}
            />
        )
    ), [handleSongPlay, handleAlbumPress, handleArtistPress, removeRecentItem]);

    return (
        <SafeAreaView className="flex-1 bg-background">
            {/* ── Header ─────────────────────────────────────────────────────── */}
            <View className="px-4 pt-2 pb-6 flex-row items-center justify-between">
                <Text variant="h1" className="text-2xl font-display text-foreground">Search</Text>
                <HeaderMenu />
            </View>

            {/* ── Search input (no auto-focus: the keyboard opens on tap) ────── */}
            <View className="mx-4 mb-1">
                <View className="flex-row items-center bg-[#282828] h-11 rounded-xl px-3">
                    <Search size={18} color="#9ca3af" />
                    <TextInput
                        ref={searchInputRef}
                        value={localQuery}
                        onChangeText={handleQueryChange}
                        onFocus={handleSearchFocus}
                        onBlur={handleSearchBlur}
                        placeholder={showingAlbums ? 'Search albums...' : showingArtists ? 'Search artists...' : 'Search songs...'}
                        placeholderTextColor="#9ca3af"
                        underlineColorAndroid="transparent"
                        selectionColor="#fbbf24"
                        cursorColor="#fbbf24"
                        className="flex-1 text-white text-md h-full px-2"
                        keyboardType="default"
                        returnKeyType="search"
                        autoCorrect={false}
                        autoCapitalize="none"
                        onSubmitEditing={handleSubmit}
                    />
                    {localQuery.length > 0 && (
                        <TouchableOpacity
                            onPress={handleClear}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                            <X size={16} color="#9ca3af" />
                        </TouchableOpacity>
                    )}
                </View>
            </View>

            {/* ── Search source chips (on focus, or while a query is typed) ─── */}
            {(isSearchFocused || localQuery.trim().length > 0) && (
                <SearchSourceChips searchType={searchType} onSearchTypeChange={handleSearchTypeChange} />
            )}

            {/* ── Content ────────────────────────────────────────────────────── */}
            <View className="flex-1">
                {isLoading && results.length === 0 ? (
                    <SearchResultsSkeleton />

                ) : error ? (
                    <View className="flex-1 items-center justify-center pt-10">
                        <Text className="text-destructive text-center mb-2">
                            Something broke. Probably not your fault. Probably.
                        </Text>
                        <Text className="text-muted-foreground text-center text-sm px-4">
                            {error instanceof Error ? error.message : 'An unknown error occurred'}
                        </Text>
                    </View>

                ) : results.length > 0 ? (
                    <FlatList<CleanedSearchResult>
                        data={results}
                        keyExtractor={keyExtractor}
                        renderItem={renderItem}
                        getItemLayout={getItemLayout}
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={styles.listContent}
                        keyboardDismissMode="on-drag"
                        keyboardShouldPersistTaps="handled"
                        initialNumToRender={25}
                        removeClippedSubviews={false}
                        overScrollMode="never"
                    />

                ) : localQuery.trim().length > 0 && !isLoading ? (
                    <View className="flex-1 items-center pt-20 px-6">
                        <Text className="text-lg font-medium text-foreground mb-2 text-center">
                            {showingAlbums
                                ? 'No albums in sight.'
                                : showingArtists
                                    ? 'No artists in sight.'
                                    : 'Your next 3-day obsession escaped our grasp.'}
                        </Text>
                        <Text className="text-muted-foreground text-center">
                            {showingAlbums
                                ? `We couldn't find any albums for "${localQuery}".`
                                : showingArtists
                                    ? `We couldn't find any artists for "${localQuery}".`
                                    : `We couldn't find anything for "${localQuery}".`}
                        </Text>
                    </View>

                ) : // Blank until the stored recents read succeeds: "No
                // recents" renders only for a confirmed-empty list.
                !recentsHydrated ? null : (
                    <>
                        {recentSongs.length > 0 ? (
                            <View className="flex-1 pt-4">
                                <View className="flex-row items-center justify-between mb-2 px-4">
                                    <Text className="text-lg font-display text-foreground">Recents</Text>
                                    <TouchableOpacity onPress={clearRecent} activeOpacity={0.7}>
                                        <Text className="text-sm text-primary font-heading">Clear all</Text>
                                    </TouchableOpacity>
                                </View>

                                <FlatList
                                    data={recentSongs}
                                    keyExtractor={keyExtractor}
                                    renderItem={renderRecentItem}
                                    showsVerticalScrollIndicator={false}
                                    contentContainerStyle={styles.listContent}
                                    keyboardDismissMode="on-drag"
                                    keyboardShouldPersistTaps="handled"
                                    initialNumToRender={20}
                                    removeClippedSubviews={false}
                                />
                            </View>
                        ) : (
                            <View className="flex-1 items-center justify-center px-6">
                                <View className="w-16 h-16 bg-[#282828] rounded-full items-center justify-center mb-4">
                                    <Icon as={Music} className="text-muted-foreground w-8 h-8" />
                                </View>
                                <Text className="text-lg font-medium text-foreground mb-2">No recents</Text>
                                <Text className="text-muted-foreground text-center text-sm">
                                    Songs, albums, and artists you open will appear here.
                                </Text>
                            </View>
                        )}
                    </>
                )}
            </View>
        </SafeAreaView>
    );
}
