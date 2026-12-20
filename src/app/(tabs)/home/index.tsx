import HomeFeedScreen from "@/features/home/screens/HomeFeedScreen";
import React, { useCallback } from "react";
import { View } from "react-native";
import { CleanedSearchResult } from "@/features/search/types";
import { buildPlayPayload } from "@/features/search/utils/playPayload";
import { usePlayer } from "@/features/playback";
import type { PlaySongMetadata } from "@/features/playback/types";

export default function FeedTab() {
    const { play, playNext, addToQueue } = usePlayer();

    const handleSongPress = useCallback((song: CleanedSearchResult) => {
        play(buildPlayPayload(song));
    }, [play]);

    // Stable per-screen queue handlers for the rows (rows must not call
    // usePlayer() themselves).
    const handlePlayNext = useCallback((payload: PlaySongMetadata) => {
        void playNext(payload);
    }, [playNext]);

    const handleAddToQueue = useCallback((payload: PlaySongMetadata) => {
        void addToQueue(payload);
    }, [addToQueue]);

    return (
        <View className="flex-1">
            <HomeFeedScreen onSongPress={handleSongPress} onPlayNext={handlePlayNext} onAddToQueue={handleAddToQueue} />
        </View>
    );
}
