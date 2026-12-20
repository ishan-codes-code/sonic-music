import { SharedPlaylistScreen } from "@/features/library/screens/SharedPlaylistScreen";
import { useLocalSearchParams } from "expo-router";

export default function SharedPlaylistRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();

  // Key by share id so opening another link remounts the screen: preview,
  // error, and save state reset instead of flashing the previous playlist.
  return <SharedPlaylistScreen key={typeof id === 'string' ? id : ''} />;
}
