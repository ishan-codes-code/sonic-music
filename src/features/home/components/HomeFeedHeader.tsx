import React, { useMemo } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';

// ─── Greeting logic ───────────────────────────────────────────────────────────

const getGreeting = (): string => {
    const hour = new Date().getHours();
    if (hour < 5) return 'Up late?';
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    if (hour < 21) return 'Good evening';
    return 'Good night';
};

const getSubtitle = (): string => {
    const hour = new Date().getHours();
    if (hour < 5) return 'Deep basslines, ambient drifts, and sounds for the quiet hours.';
    if (hour < 12) return 'Warm acoustic sessions and uplifting rhythms to set the morning tempo.';
    if (hour < 17) return 'Dynamic grooves, chart-toppers, and momentum to power your afternoon.';
    if (hour < 21) return 'Golden-hour melodies, sunset soul, and tracks to wind down the day.';
    return 'Mellow frequencies, smooth jazz, and late-night vinyl warmth.';
};

// ─── Component ────────────────────────────────────────────────────────────────

const HomeFeedHeader = React.memo(() => {
    const greeting = useMemo(getGreeting, []);
    const subtitle = useMemo(getSubtitle, []);

    return (
        <View className="px-4 pt-2 pb-4">

            <Text className="text-3xl text-foreground tracking-tight font-display">
                {greeting}
            </Text>
            <Text className="text-sm text-muted-foreground mt-1">{subtitle}</Text>
        </View>
    );
});

HomeFeedHeader.displayName = 'HomeFeedHeader';

export default HomeFeedHeader;
