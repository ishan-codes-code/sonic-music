import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { libraryApi } from "../api/library.api";
import type { PlayListReqPayload } from "../types";

export function usePlaylistIdsBySong(songId: string) {
  return useQuery({
    queryKey: ["playlistIdsBySong", songId],
    queryFn: () => libraryApi.getUserPlaylistIdsBySong(songId),
    enabled: !!songId,
  });
}

export function useLibrary() {
  const queryClient = useQueryClient();

  const playlistsQuery = useQuery({
    queryKey: ["userPlaylists"],
    queryFn: libraryApi.getUserPlaylists,
  });

  const createPlaylistMutation = useMutation({
    mutationFn: libraryApi.createPlaylist,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["userPlaylists"] });
    },
  });

  const deletePlaylistMutation = useMutation({
    mutationFn: libraryApi.deletePlaylist,
    onSuccess: (_, playlistId) => {
      queryClient.invalidateQueries({ queryKey: ["userPlaylists"] });
      queryClient.invalidateQueries({
        queryKey: ["collection", playlistId, false],
      });
      queryClient.invalidateQueries({ queryKey: ["playlistIdsBySong"] });
    },
  });

  const updatePlaylistMutation = useMutation({
    mutationFn: ({
      playlistId,
      payload,
    }: {
      playlistId: string;
      payload: Partial<PlayListReqPayload>;
    }) => libraryApi.updatePlaylist(playlistId, payload),
    onSuccess: (_, { playlistId }) => {
      queryClient.invalidateQueries({
        queryKey: ["playlistSongs", playlistId],
      });
      queryClient.invalidateQueries({ queryKey: ["userPlaylists"] });

      // invalidate collection query
      queryClient.invalidateQueries({
        queryKey: ["collection", playlistId, false],
      });
    },
  });

  const addSongToPlaylistMutation = useMutation({
    mutationFn: libraryApi.addSongToPlaylist,
    onSuccess: (_, { playlistId, songId }) => {
      queryClient.invalidateQueries({
        queryKey: ["playlistSongs", playlistId],
      });
      queryClient.invalidateQueries({ queryKey: ["userPlaylists"] });
      queryClient.invalidateQueries({
        queryKey: ["collection", playlistId, false],
      });
      queryClient.invalidateQueries({
        queryKey: ["playlistIdsBySong", songId],
      });
    },
  });

  const removeSongFromPlaylistMutation = useMutation({
    mutationFn: ({
      playlistId,
      songId,
    }: {
      playlistId: string;
      songId: string;
    }) => libraryApi.removeSongFromPlaylist(playlistId, songId),
    // onSettled (not just onSuccess): the backend delete + reorder is not
    // atomic, so refetch server truth after errors too instead of trusting
    // local state.
    onSettled: (_, __, { playlistId, songId }) => {
      queryClient.invalidateQueries({
        queryKey: ["playlistSongs", playlistId],
      });
      queryClient.invalidateQueries({ queryKey: ["userPlaylists"] });

      // invalidate collection query
      queryClient.invalidateQueries({
        queryKey: ["collection", playlistId, false],
      });

      // refresh the song-to-playlists lookup (thumbnails/counts change)
      queryClient.invalidateQueries({
        queryKey: ["playlistIdsBySong", songId],
      });
    },
  });

  return {
    playlists: playlistsQuery.data ?? [],
    isLoading: playlistsQuery.isLoading,
    isFetching: playlistsQuery.isFetching,
    refetch: playlistsQuery.refetch,

    createPlaylist: createPlaylistMutation.mutateAsync,
    isCreating: createPlaylistMutation.isPending,

    updatePlaylist: updatePlaylistMutation.mutateAsync,
    isUpdating: updatePlaylistMutation.isPending,

    deletePlaylist: deletePlaylistMutation.mutateAsync,
    isDeleting: deletePlaylistMutation.isPending,

    addSongToPlaylist: addSongToPlaylistMutation.mutateAsync,
    isAdding: addSongToPlaylistMutation.isPending,

    removeSongFromPlaylist: removeSongFromPlaylistMutation.mutateAsync,
    isRemoving: removeSongFromPlaylistMutation.isPending,
  };
}
