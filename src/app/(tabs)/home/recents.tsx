import HistoryScreen from "@/features/history/screens/HistoryScreen";
import React, { useCallback } from "react";
import { View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";

export default function RecentsTab() {
    const queryClient = useQueryClient();

    // Refresh history when Recents regains focus (the tab stays mounted, so
    // without this it would keep showing the data from its first visit).
    // HistoryScreen itself is unchanged.
    useFocusEffect(
        useCallback(() => {
            void queryClient.invalidateQueries({ queryKey: ["listening-history"], refetchType: "active" });
        }, [queryClient]),
    );

    return (
        <View className="flex-1">
            <HistoryScreen />
        </View>
    );
}
