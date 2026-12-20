import React, { useState, useCallback, useRef, useEffect } from "react";
import { View, TouchableOpacity, ActivityIndicator } from "react-native";
import { Text } from "@/components/ui/text";
import { Image } from "expo-image";
import { EllipsisVertical, Mic2, X, Play, SkipForward, ListMusic, Share2 } from "lucide-react-native";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useDeleteHistory } from "../hooks/useHistory";
import { Icon } from "@/components/ui/icon";
import { ListeningEvent } from "../types";
import { CleanedSearchResult } from "@/features/search";
import { buildPlayPayload } from "@/features/search/utils/playPayload";
import { getListArtworkUrl } from "@/features/search/utils/artwork";
import { useBottomSheet } from "@/features/drawer";
import { OptionsDrawer } from "@/features/drawer/components/OptionsDrawer";
import { usePlayer } from "@/features/playback/hooks/usePlayer";
import { shareSong } from "@/features/song/utils/shareSong";
import { pickShareIdentity } from "@/features/song/utils/shareLink";
import * as Haptics from "expo-haptics";




type HistorySongCardProps = {
  onPress: (event: any) => void;
  onRemove?: () => void | Promise<void>;
} & (
    | { event: ListeningEvent; song?: never }
    | { song: CleanedSearchResult; event?: never }
  );







const formatPlayedAt = (dateString: string) => {
  const date = new Date(dateString);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const HistorySongCard = React.memo((props: HistorySongCardProps) => {
  const { onPress, onRemove, event, song } = props;

  const trackName = event ? event.song.trackName : song?.title ?? "";
  const artistName = event
    ? (event.song.artists ? event.song.artists.map((a: { name: string }) => a.name).join(", ") : "")
    : song?.artist ?? "";
  const imageUri = event ? event.song.image : song?.artwork;
  const playedAt = event?.playedAt;

  const { open, close } = useBottomSheet();
  const { playNext, addToQueue } = usePlayer();

  const [isOpen, setIsOpen] = useState(false);
  const { mutateAsync: deleteEvent, isPending: isDeletePending } = useDeleteHistory();
  const [isLocalPending, setIsLocalPending] = useState(false);

  const isPending = isDeletePending || isLocalPending;

  // Latest Ref Pattern to avoid unnecessary re-renders
  const onPressRef = useRef(onPress);
  useEffect(() => {
    onPressRef.current = onPress;
  });

  const handlePress = useCallback(() => {
    onPressRef.current?.(event ?? song);
  }, [event, song]);

  // History events are backend songs: queue by songId. (The old code sent
  // the server UUID as externalId, which is the iTunes-origin lookup path.)
  const handlePlayNext = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
    const trackData = event
      ? { songId: event.song.id }
      : song ? buildPlayPayload(song) : null;
    if (!trackData) return;
    await playNext(trackData);
  }, [playNext, event, song]);

  const handleAddToQueue = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
    const trackData = event
      ? { songId: event.song.id }
      : song ? buildPlayPayload(song) : null;
    if (!trackData) return;
    await addToQueue(trackData);
  }, [addToQueue, event, song]);






  const handleOpenOptions = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });

    // ListeningEvent → backend song (shares its youtubeId; HistorySong
    // carries no iTunes id to add as preview-only `it`); search row → video
    // id for ytm rows, iTunes track id otherwise (a single identity today —
    // `song.id` is never passed as both). No usable external id → no Share.
    const shareTarget = event
      ? pickShareIdentity({ youtubeId: event.song.youtubeId })
      : song
        ? pickShareIdentity({
            youtubeId: song.source === 'ytm' ? song.youtubeId ?? song.id : song.youtubeId,
            externalId: song.source === 'ytm' ? undefined : song.id,
          })
        : null;
    const shareTitle = event ? event.song.trackName : song?.title ?? "";

    const currentActions = onPressRef.current !== undefined
      ? [
        {
          label: "Play",
          icon: <Icon as={Play} size={18} className="mr-2" />,
          onPress: handlePress,
        },
        {
          label: "Play Next",
          icon: <Icon as={SkipForward} size={18} className="mr-2" />,
          onPress: () => {
            handlePlayNext();
            close();
          },
        },
        {
          label: "Add to Queue",
          icon: <Icon as={ListMusic} size={18} className="mr-2" />,
          onPress: () => {
            handleAddToQueue();
            close();
          }
        },
        ...(shareTarget ? [{
          label: "Share",
          icon: <Icon as={Share2} size={18} className="mr-2" />,
          onPress: () => {
            shareSong({ ...shareTarget, trackName: shareTitle });
            close();
          },
        }] : [])
      ]
      : [];

    requestAnimationFrame(() => {
      open(
        <OptionsDrawer
          image={imageUri}
          title={trackName}
          subtitle={artistName}
          actions={currentActions}
        />
      );
    });
  }, [handlePress, handlePlayNext, handleAddToQueue, close, open, imageUri, trackName, artistName, event, song]);

  const handleDelete = async () => {
    try {
      if (onRemove) {
        setIsLocalPending(true);
        await onRemove();
        setIsLocalPending(false);
      } else {
        if (event && event.id) {
          await deleteEvent(event.id);
        }
      }
      setIsOpen(false);
    } catch (error) {
      console.error(error);
      setIsLocalPending(false);
    }
  };

  // Row mirrors RemoteSongListCard's look: 48px artwork with ml-4/mr-3,
  // same title/subtitle sizes, same ghost icon buttons. Only the playedAt
  // line and the remove button are history-specific (both functional).
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => onPress(event ?? song)}
      className="flex-row items-center w-full"
    >
      <View className="w-12 h-12 bg-secondary/50 overflow-hidden ml-4 mr-3 rounded-md">
        {imageUri ? (
          <Image
            source={{ uri: getListArtworkUrl(imageUri) }}
            recyclingKey={song?.id ?? event?.id}
            style={{ width: "100%", height: "100%" }}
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

      <View className="flex-1 justify-center mr-2 py-2">
        <Text numberOfLines={1} className="text-base text-foreground font-display">
          {trackName}
        </Text>
        <Text numberOfLines={1} className="text-sm text-muted-foreground mt-0.5">
          {`Song • ${artistName}`}
        </Text>
        {playedAt && (
          <Text numberOfLines={1} className="text-[12px] text-muted-foreground/80 mt-1">
            {formatPlayedAt(playedAt)}
          </Text>
        )}
      </View>

      <View className="flex-row items-center">
        <Button
          variant="ghost"
          size="icon"
          className="h-10 w-10 rounded-full"
          onPress={(e) => { e.stopPropagation?.(); handleOpenOptions(); }}
        >
          <Icon as={EllipsisVertical} className="text-muted-foreground" size={20} />
        </Button>
        {song ? (
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 rounded-full mr-1"
            onPress={handleDelete}
            disabled={isPending}
          >
            {isPending ? (
              <ActivityIndicator size="small" color="#9ca3af" />
            ) : (
              <Icon as={X} size={20} className="text-muted-foreground" />
            )}
          </Button>
        ) : (
          <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
            <AlertDialogTrigger asChild>
              {/* Stays a host TouchableOpacity: the trigger clones props incl.
                  ref into its child, and Button does not forward refs. Sized
                  to match the ghost icon buttons above. */}
              <TouchableOpacity className="h-10 w-10 items-center justify-center rounded-full mr-1">
                <Icon as={X} size={20} className="text-muted-foreground" />
              </TouchableOpacity>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove from history?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently remove "{trackName}" from your listening history.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isPending}>
                  <Text>Cancel</Text>
                </AlertDialogCancel>
                <Button onPress={handleDelete} disabled={isPending}>
                  {isPending && <ActivityIndicator size="small" color="#000" className="mr-2" />}
                  <Text>{isPending ? "Deleting..." : "Delete"}</Text>
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </View>
    </TouchableOpacity>
  );
});

HistorySongCard.displayName = "HistorySongCard";
export default HistorySongCard;
