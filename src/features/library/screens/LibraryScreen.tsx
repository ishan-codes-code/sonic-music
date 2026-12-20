import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  LayoutAnimation,
} from 'react-native';

import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Haptics from "expo-haptics";
import { MINIPLAYER_LIST_BOTTOM_PADDING } from '@/features/miniplayer/constants';

import { useLibrary } from '../hooks/useLibrary';
import { useLibraryLayoutStore } from '../store/libraryLayoutStore';
import { Playlist } from '../types';
import { useAuth } from '@/features/auth';
import { useToast } from '@/features/Toast/hooks/useToast';
import { useBottomSheet } from '@/features/drawer';

import { LibraryHeader } from '../components/LibraryHeader';
import { PlaylistGridItem } from '../components/PlaylistGridItem';
import { PlaylistListItem } from '../components/PlaylistListItem';
import { AddPlaylistModal } from '../components/AddPlaylistModal';
import { LibrarySkeleton } from '../components/LibrarySkeleton';
import { LibraryEmptyState } from '../components/LibraryEmptyState';
import { DeletePlaylistDialog } from '../components/DeletePlaylistDialog';
import { SharePlaylistDialog } from '../components/SharePlaylistDialog';
import { isFavoritesPlaylist, orderFavoritesFirst } from '../utils/favoritesFirst';
import { canDeletePlaylist } from '../utils/playlistGuards';
import { shareActionErrorMessage } from '../utils/shareErrors';
import { sharePlaylist } from '../utils/sharePlaylist';
import { OptionsDrawer } from '@/features/drawer/components/OptionsDrawer';
import AnimatedPressable from '@/components/AnimatedPressable';
import { Icon } from '@/components/ui/icon';
import { ArrowUpDown, LayoutGrid, Link2Off, List, Pencil, Share2, Trash2 } from 'lucide-react-native';

export const LibraryScreen = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const toast = useToast();
  const { open, close } = useBottomSheet();

  const {
    playlists,
    isLoading,
    createPlaylist,
    isCreating,
    updatePlaylist,
    isUpdating,
    deletePlaylist,
    isDeleting,
  } = useLibrary();

  // Persisted grid/list choice (survives restarts; the in-memory store
  // keeps repeat tab visits flash-free).
  const layout = useLibraryLayoutStore((s) => s.layout);
  const toggleStoredLayout = useLibraryLayoutStore((s) => s.toggleLayout);

  useEffect(() => {
    void useLibraryLayoutStore.getState().hydrate();
  }, []);
  const [showModal, setShowModal] = useState(false);
  const [playlistToDelete, setPlaylistToDelete] = useState<Playlist | null>(null);
  const [playlistToEdit, setPlaylistToEdit] = useState<Playlist | null>(null);
  const [playlistToShare, setPlaylistToShare] = useState<Playlist | null>(null);
  const [isSharing, setIsSharing] = useState(false);

  // Favorites first, the rest in their current order — one list, both layouts.
  const orderedPlaylists = orderFavoritesFirst(playlists, user?.favoritesPlaylistId);
  const isFavorite = (playlist: Playlist) =>
    isFavoritesPlaylist(playlist, user?.favoritesPlaylistId);
  // Favorites always exists: with no other playlists the compact add-playlist
  // hint renders under it instead of the full-screen empty state.
  const hasOnlyFavorites =
    orderedPlaylists.length > 0 && orderedPlaylists.every(isFavorite);

  const handleCreatePlaylist = async (data: { name: string; description?: string }) => {
    try {
      // Creates always land private; publishing is a separate PATCH.
      await createPlaylist({
        name: data.name,
        description: data.description ?? null,
      });
      setShowModal(false);
      toast.success('Playlist created');
    } catch (error) {
      toast.error('Failed to create playlist');
    }
  };

  const handleUpdatePlaylist = async (data: { name?: string; description?: string; isPublic?: boolean }) => {
    if (!playlistToEdit) return;
    try {
      await updatePlaylist({
        playlistId: playlistToEdit.id,
        payload: data
      });
      setPlaylistToEdit(null);
      toast.success('Playlist updated');
    } catch (error) {
      // The form stays open (nothing was saved); sharing failures map to
      // their own copy, everything else to the generic fallback.
      toast.error(shareActionErrorMessage(error, { isPublish: data.isPublic === true }));
    }
  };

  const handleSharePress = (playlist: Playlist) => {
    close();
    // Publishing needs at least one song — checked before any dialog or call.
    // Only an explicit zero blocks: an absent count proceeds (direct share
    // for already-public playlists, publish confirm otherwise).
    if (playlist.songCount === 0) {
      toast.error('Add a song first');
      return;
    }
    if (playlist.isPublic && playlist.shareId) {
      void sharePlaylist({ shareId: playlist.shareId, name: playlist.name });
      return;
    }
    // Private (or a stale public row without an id): confirm publishing.
    setPlaylistToShare(playlist);
  };

  const confirmShare = async () => {
    if (!playlistToShare || isSharing) return;
    setIsSharing(true);
    try {
      const updated = await updatePlaylist({
        playlistId: playlistToShare.id,
        payload: { isPublic: true },
      });
      setPlaylistToShare(null);
      // The mutation already refreshed the list; share the returned id
      // (fresh even if the dialog's copy went stale).
      if (updated.shareId) {
        await sharePlaylist({ shareId: updated.shareId, name: updated.name });
      } else {
        toast.error('Something went wrong. Try again later.');
      }
    } catch (error) {
      // The dialog stays open for a retry; nothing was published.
      toast.error(shareActionErrorMessage(error, { isPublish: true }));
    } finally {
      setIsSharing(false);
    }
  };

  const handleStopSharing = async (playlist: Playlist) => {
    close();
    try {
      await updatePlaylist({
        playlistId: playlist.id,
        payload: { isPublic: false },
      });
      toast.success('Playlist is private again');
    } catch (error) {
      toast.error(shareActionErrorMessage(error));
    }
  };

  const handleDeletePlaylist = (playlist: Playlist) => {
    // Favorites can never be deleted (defense in depth: the menu item is
    // already gated, so this only fires on stale state).
    if (!canDeletePlaylist(playlist, user?.favoritesPlaylistId)) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    close();
    setPlaylistToDelete(playlist);
  };

  const confirmDelete = async () => {
    if (!playlistToDelete) return;
    // Refuse to run for a non-deletable playlist, even if one reached the
    // dialog through stale state.
    if (!canDeletePlaylist(playlistToDelete, user?.favoritesPlaylistId)) {
      setPlaylistToDelete(null);
      return;
    }

    try {
      await deletePlaylist(playlistToDelete.id);
      toast.success('Playlist deleted');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      toast.error('Failed to delete playlist');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setPlaylistToDelete(null);
    }
  };

  const handleLongPress = (playlist: Playlist) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    // Every playlist gets Share / Edit / Stop-sharing (when public) —
    // including Favorites. Only Delete is withheld from it (gated below).
    const actions = [
      {
        label: 'Share',
        icon: <Icon as={Share2} size={20} className='text-foreground' />,
        onPress: () => handleSharePress(playlist)
      },
      {
        label: "Edit Playlist",
        icon: <Icon as={Pencil} size={20} className='text-foreground' />,
        onPress: () => {
          close();
          setPlaylistToEdit(playlist);
        }
      }
    ];

    if (playlist.isPublic) {
      actions.push({
        label: 'Stop sharing',
        icon: <Icon as={Link2Off} size={20} className='text-foreground' />,
        onPress: () => handleStopSharing(playlist)
      });
    }

    if (canDeletePlaylist(playlist, user?.favoritesPlaylistId)) {
      actions.push({
        label: 'Delete Playlist',
        icon: <Icon as={Trash2} size={20} className='text-foreground' />,
        onPress: () => handleDeletePlaylist(playlist)
      });
    }

    open(
      <OptionsDrawer
        image={playlist.thumbnailUrl ?? []}
        title={playlist.name}
        subtitle={playlist.description || "Playlist"}
        actions={actions}
      />
    );
  };

  const navigateToPlaylist = (id: string) => {
    router.push({
      pathname: '/(tabs)/collections/[id]',
      params: { id, isRemote: 'false', from: 'library' },

    });
  };

  if (isLoading && playlists.length === 0) {
    return <LibrarySkeleton />;
  }


  const toggleLayout = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    void toggleStoredLayout();
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      {/* <LibrarySkeleton /> */}
      <LibraryHeader
        onAddPress={() => setShowModal(true)}
      />

      <FlatList
        data={orderedPlaylists}
        key={layout}
        numColumns={layout === 'grid' ? 3 : 1}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: MINIPLAYER_LIST_BOTTOM_PADDING + insets.bottom, paddingHorizontal: 16 }}
        columnWrapperStyle={layout === 'grid' ? { gap: 12 } : undefined}
        ItemSeparatorComponent={layout === 'list' ? () => <View className="h-2" /> : null}
        ListEmptyComponent={
          <LibraryEmptyState onAddPress={() => setShowModal(true)} />
        }
        ListFooterComponent={
          hasOnlyFavorites ? (
            <LibraryEmptyState compact onAddPress={() => setShowModal(true)} />
          ) : null
        }
        ListHeaderComponent={
          <View>
            {orderedPlaylists.length > 0 && (
              <View className="mb-4 flex-row items-center justify-between">
                <AnimatedPressable
                  hitSlopSize={12}
                  scaleTo={1}
                  feedback="timing"
                  pressedOpacity={0.5}
                  className="flex-row items-center gap-2"
                >
                  <Icon as={ArrowUpDown} size={16} className="text-foreground" />
                  <Text className="text-foreground text-sm font-heading-medium">Recents</Text>
                </AnimatedPressable>

                <AnimatedPressable
                  onPress={toggleLayout}
                  hitSlopSize={12}
                  feedback="snappy"
                  scaleTo={0.82}
                  className="rounded-full"
                  accessibilityLabel="Toggle layout"
                >
                  <Icon
                    as={layout === 'grid' ? List : LayoutGrid}
                    size={20}
                    className="fill-foreground text-foreground"
                  />
                </AnimatedPressable>
              </View>
            )}
          </View>
        }
        renderItem={({ item }: { item: Playlist }) => {
          // Favorites gets the same long-press menu (Share / Edit / Stop
          // sharing); only Delete is withheld from it, inside the menu.
          const favorite = isFavorite(item);
          const onLongPress = () => handleLongPress(item);
          return layout === 'grid' ? (
            <PlaylistGridItem
              playlist={item}
              isFavorite={favorite}
              onPress={() => navigateToPlaylist(item.id)}
              onLongPress={onLongPress}
            />
          ) : (
            <PlaylistListItem
              playlist={item}
              isFavorite={favorite}
              onPress={() => navigateToPlaylist(item.id)}
              onLongPress={onLongPress}
            />
          );
        }}
      />


      <AddPlaylistModal
        visible={showModal || !!playlistToEdit}
        isCreating={isCreating}
        isUpdating={isUpdating}
        playlist={playlistToEdit}
        onCancel={() => {
          setShowModal(false);
          setPlaylistToEdit(null);
        }}
        onCreate={handleCreatePlaylist}
        onUpdate={handleUpdatePlaylist}
        defaultName={`My playlist #${playlists.length + 1}`}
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
        onConfirm={confirmShare}
        isSharing={isSharing}
      />
    </SafeAreaView>
  );
};
