import { CollectionScreen } from "@/features/collections/screens/CollectionScreen";
import { useLocalSearchParams } from "expo-router";

export default function CollectionRoute() {
    const { id, mix, isRemote } = useLocalSearchParams<{ id: string; mix: string; isRemote: string }>();

    // Key by identity so a new collection remounts the screen: scroll
    // position, header entrance animations, artwork colours, and dialog
    // state reset instead of flashing the previous collection for a frame.
    // Reopening the same collection keeps the same key (and its state).
    return <CollectionScreen key={`${id}|${mix ?? ''}|${isRemote ?? ''}`} />;
}
