import SongDeepLinkRoute from "@/features/song/screens/SongDeepLinkRouteScreen";
import { useLocalSearchParams } from "expo-router";

export default function LibraryPage() {
  const { id, source } = useLocalSearchParams<{ id: string; source?: string }>();

  // Key by identity so a different song link remounts the resolver — its
  // attempt state resets instead of replaying the previous link (same
  // pattern as collections/[id] and p/[id]). Reopening the SAME link keeps
  // the key and the mounted screen; the resolver's focus effect handles
  // that re-entry.
  return <SongDeepLinkRoute key={`${source ?? ''}|${typeof id === 'string' ? id : ''}`} />;
}
